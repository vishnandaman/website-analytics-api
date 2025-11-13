const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');

class App {
  static async create(data) {
    const { name, domain, description, user_id, user_email } = data;
    const query = `
      INSERT INTO apps (name, domain, description, user_id, user_email)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `;
    const values = [name, domain, description, user_id, user_email];
    const result = await pool.query(query, values);
    return result.rows[0];
  }

  static async findById(id) {
    const query = 'SELECT * FROM apps WHERE id = $1';
    const result = await pool.query(query, [id]);
    return result.rows[0];
  }

  static async findByUserId(userId) {
    const query = 'SELECT * FROM apps WHERE user_id = $1 AND is_active = TRUE ORDER BY created_at DESC';
    const result = await pool.query(query, [userId]);
    return result.rows;
  }

  static async update(id, data) {
    const { name, domain, description } = data;
    const query = `
      UPDATE apps
      SET name = $1, domain = $2, description = $3
      WHERE id = $4
      RETURNING *
    `;
    const values = [name, domain, description, id];
    const result = await pool.query(query, values);
    return result.rows[0];
  }

  static async deactivate(id) {
    const query = 'UPDATE apps SET is_active = FALSE WHERE id = $1 RETURNING *';
    const result = await pool.query(query, [id]);
    return result.rows[0];
  }
}

module.exports = App;

