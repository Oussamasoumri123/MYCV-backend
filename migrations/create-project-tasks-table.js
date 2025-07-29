const connection = require('../config/oracle.config');

const createProjectTasksTable = async () => {
  let conn;
  try {
    conn = await connection();
    const sql = `
      CREATE TABLE project_tasks (
        id VARCHAR2(50) PRIMARY KEY,
        project_id VARCHAR2(50) NOT NULL,
        task_description CLOB NOT NULL,
        task_order NUMBER DEFAULT 1,
        createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_task_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      )
    `;
    await conn.execute(sql);
    console.log('Table "project_tasks" created.');
  } catch (err) {
    if (err.errorNum === 955) console.log('Table "project_tasks" already exists.');
    else console.error('Error creating project_tasks table:', err.message);
  } finally {
    if (conn) await conn.close();
  }
};

module.exports = { createProjectTasksTable };
