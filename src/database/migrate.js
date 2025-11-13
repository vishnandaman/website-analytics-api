const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function migrate() {
  const dbName = process.env.DB_NAME || 'analytics_db';
  
  // First, verify database exists
  const adminPool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: 'postgres',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    max: 1,
  });

  try {
    const checkResult = await adminPool.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [dbName]
    );

    if (checkResult.rows.length === 0) {
      console.error(`Error: Database "${dbName}" does not exist.`);
      console.error('Please run: npm run create-db');
      console.error('Or: npm run setup:db');
      await adminPool.end();
      process.exit(1);
    }
    await adminPool.end();
  } catch (error) {
    console.error('Error checking database:', error.message);
    await adminPool.end();
    throw error;
  }

  // Connect to target database
  const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: dbName,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    max: 1,
  });

  try {
    console.log(`Running database migration on ${dbName}...`);
    const schema = fs.readFileSync(
      path.join(__dirname, 'schema.sql'),
      'utf8'
    );
    
    // Extract function definitions first (they use $$ which breaks simple splitting)
    const functions = [];
    const functionPlaceholder = '__FUNCTION_PLACEHOLDER__';
    
    // Match: CREATE [OR REPLACE] FUNCTION ... $$ ... $$ language ...;
    const functionRegex = /CREATE\s+(OR\s+REPLACE\s+)?FUNCTION[^$]*\$\$[\s\S]*?\$\$[^;]*;/gi;
    let functionIndex = 0;
    
    let processedSchema = schema.replace(functionRegex, (match) => {
      const placeholder = `${functionPlaceholder}${functionIndex}`;
      functions[functionIndex] = match.trim();
      functionIndex++;
      return placeholder;
    });
    
    // Remove SQL comments
    processedSchema = processedSchema
      .split('\n')
      .map(line => {
        const trimmed = line.trim();
        if (trimmed.startsWith('--')) {
          return '';
        }
        const commentIndex = line.indexOf('--');
        if (commentIndex > 0) {
          return line.substring(0, commentIndex).trimEnd();
        }
        return line;
      })
      .join('\n');
    
    // Split by semicolons (functions are now protected as placeholders)
    let statements = processedSchema
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0 && !stmt.match(/^\s*$/));
    
    // Replace function placeholders with actual functions
    const finalStatements = [];
    for (const stmt of statements) {
      // Check if this statement is just a placeholder (standalone function)
      const standaloneMatch = stmt.match(new RegExp(`^${functionPlaceholder}(\\d+)$`));
      if (standaloneMatch) {
        const funcIndex = parseInt(standaloneMatch[1]);
        if (functions[funcIndex]) {
          finalStatements.push(functions[funcIndex]);
          continue;
        }
      }
      
      // Check if statement contains a placeholder (function within statement)
      const placeholderRegex = new RegExp(`${functionPlaceholder}(\\d+)`, 'g');
      let hasPlaceholder = false;
      let replacedStmt = stmt;
      
      replacedStmt = replacedStmt.replace(placeholderRegex, (match, index) => {
        hasPlaceholder = true;
        const funcIndex = parseInt(index);
        return functions[funcIndex] || match;
      });
      
      if (hasPlaceholder && replacedStmt) {
        finalStatements.push(replacedStmt);
      } else if (!hasPlaceholder && replacedStmt.trim().length > 0) {
        finalStatements.push(replacedStmt);
      }
    }
    
    console.log(`Found ${finalStatements.length} SQL statements to execute`);
    
    // Execute each statement
    for (let i = 0; i < finalStatements.length; i++) {
      const statement = finalStatements[i].trim();
      
      if (!statement || statement.length === 0) {
        continue;
      }
      
      try {
        const sql = statement.endsWith(';') ? statement : statement + ';';
        await pool.query(sql);
      } catch (error) {
        // Skip errors for objects that already exist
        const isHarmlessError = 
          error.code === '42P07' ||      // duplicate_table
          error.code === '42710' ||      // duplicate_object
          error.code === '42704' ||      // undefined_object
          error.code === '42723' ||      // duplicate_function
          error.code === '42883' ||      // undefined_function
          error.message && (
            error.message.includes('already exists') ||
            error.message.includes('does not exist') ||
            error.message.includes('already defined') ||
            error.message.includes('is already a member')
          );
        
        if (!isHarmlessError) {
          console.error(`Migration error: ${error.message}`);
          console.error(`Statement: ${statement.substring(0, 200)}...`);
          throw error;
        }
      }
    }
    
    console.log('Database migration completed successfully');
  } catch (error) {
    console.error('Migration error:', error);
    throw error;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  migrate()
    .then(() => {
      console.log('Migration completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Migration failed:', error);
      process.exit(1);
    });
}

module.exports = migrate;
