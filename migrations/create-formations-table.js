const connection = require('../config/oracle.config');

const createFormationsTable = async () => {
  let conn;
  try {
    conn = await connection();
    const sql = `
      CREATE TABLE formations (
        id VARCHAR2(50) PRIMARY KEY,
        profile_id VARCHAR2(50) NOT NULL,
        etablissement VARCHAR2(255) NOT NULL,
        diplome VARCHAR2(255) NOT NULL,
        language VARCHAR2(2) DEFAULT 'fr',
        createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_formation_profile FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
      )
    `;
    await conn.execute(sql);
    console.log('Table "formations" created.');
  } catch (err) {
    if (err.errorNum === 955) console.log('Table "formations" already exists.');
    else console.error('Error creating formations table:', err.message);
  } finally {
    if (conn) await conn.close();
  }
};

module.exports = { createFormationsTable };
