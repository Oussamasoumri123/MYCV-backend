const connection = require('../config/oracle.config');

const createProjectsTable = async () => {
  let conn;
  try {
    conn = await connection();
    const sql = `
      CREATE TABLE projects (
        id VARCHAR2(50) PRIMARY KEY,
        experience_id VARCHAR2(50) NOT NULL,
        client VARCHAR2(255) NOT NULL,
        contexte CLOB,
        pjt_date_from DATE NOT NULL,
        pjt_date_to DATE NULL,
        is_current NUMBER(1) DEFAULT 0,
        createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_proj_experience FOREIGN KEY (experience_id) REFERENCES experiences(id) ON DELETE CASCADE
      )
    `;
    await conn.execute(sql);
    console.log('Table "projects" created.');
  } catch (err) {
    if (err.errorNum === 955) console.log('Table "projects" already exists.');
    else console.error('Error creating projects table:', err.message);
  } finally {
    if (conn) await conn.close();
  }
};

module.exports = { createProjectsTable };
