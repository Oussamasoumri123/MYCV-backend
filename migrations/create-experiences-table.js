const connection = require('../config/oracle.config');

const createExperiencesTable = async () => {
  let conn;
  try {
    conn = await connection();
    const sql = `
      CREATE TABLE experiences (
        id VARCHAR2(50) PRIMARY KEY,
        profile_id VARCHAR2(50) NOT NULL,
        employeur VARCHAR2(255) NOT NULL,
        expposte VARCHAR2(255) NOT NULL,
        exp_date_from DATE NOT NULL,
        exp_date_to DATE NULL,
        is_current NUMBER(1) DEFAULT 0,
        language VARCHAR2(10) DEFAULT 'fr',
        createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_exp_profile FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
      )
    `;
    await conn.execute(sql);
    console.log('Table "experiences" created.');
  } catch (err) {
    if (err.errorNum === 955) console.log('Table "experiences" already exists.');
    else console.error('Error creating experiences table:', err.message);
  } finally {
    if (conn) await conn.close();
  }
};

module.exports = { createExperiencesTable };
