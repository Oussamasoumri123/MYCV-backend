const connection = require('../config/oracle.config');
const oracledb = require('oracledb');

module.exports.createUser = async (userData) => {
  const conn = await connection();
  try {
    const insertSQL = `
      INSERT INTO users (id, prenom, nom, email, pays, telephone, password, type, flag, activationCode, createdAt, updatedAt)
      VALUES (:id, :prenom, :nom, :email, :pays, :telephone, :password, :type, :flag, :activationCode, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    `;
    await conn.execute(insertSQL, userData);
    await conn.commit();
  } finally {
    await conn.close();
  }
};

module.exports.getUserByEmail = async (email) => {
  const conn = await connection();
  try {
    const result = await conn.execute('SELECT * FROM users WHERE email = :email', { email }, { outFormat: oracledb.OBJECT });
    return result.rows[0];
  } finally {
    await conn.close();
  }
};

module.exports.getAllUsers = async () => {
  const conn = await connection();
  try {
    const result = await conn.execute('SELECT * FROM users');
    return result.rows;
  } finally {
    await conn.close();
  }
};

module.exports.getUserById = async (id) => {
  const conn = await connection();
  try {
    const result = await conn.execute('SELECT * FROM users WHERE id = :id', { id }, { outFormat: oracledb.OBJECT });
    return result.rows[0];
  } finally {
    await conn.close();
  }
};

// Method for confirming the user account and updating the flag to 1
module.exports.confirmUser = async (activationCode) => {
  const conn = await connection();
  try {
    const updateSQL = `
      UPDATE users
      SET flag = 1, updatedAt = CURRENT_TIMESTAMP
      WHERE activationCode = :activationCode AND flag = 0
    `;
    const result = await conn.execute(updateSQL, { activationCode });
    await conn.commit();
    return result.rowsAffected > 0;  // Return true if a row was updated
  } finally {
    await conn.close();
  }
};

// Update a user by ID
module.exports.updateUserById = async (id, userData) => {
  const conn = await connection();
  try {
    // Build dynamic SQL query based on provided fields
    const fields = [];
    const values = { id };
    
    // Only include fields that are provided in userData
    if (userData.prenom !== undefined) {
      fields.push('prenom = :prenom');
      values.prenom = userData.prenom;
    }
    if (userData.nom !== undefined) {
      fields.push('nom = :nom');
      values.nom = userData.nom;
    }
    if (userData.email !== undefined) {
      fields.push('email = :email');
      values.email = userData.email;
    }
    if (userData.pays !== undefined) {
      fields.push('pays = :pays');
      values.pays = userData.pays;
    }
    if (userData.telephone !== undefined) {
      fields.push('telephone = :telephone');
      values.telephone = userData.telephone;
    }
    if (userData.type !== undefined) {
      fields.push('type = :type');
      values.type = userData.type;
    }
    
    // Always update the timestamp
    fields.push('updatedAt = CURRENT_TIMESTAMP');
    
    // If no fields to update, return false
    if (fields.length === 1) { // Only timestamp field
      return false;
    }
    
    const updateSQL = `
      UPDATE users
      SET ${fields.join(', ')}
      WHERE id = :id
    `;
    
    const result = await conn.execute(updateSQL, values);
    await conn.commit();
    return result.rowsAffected > 0;
  } finally {
    await conn.close();
  }
};

// Delete a user by ID
module.exports.deleteUserById = async (id) => {
  const conn = await connection();
  try {
    const deleteSQL = 'DELETE FROM users WHERE id = :id';
    const result = await conn.execute(deleteSQL, { id });
    await conn.commit();
    return result.rowsAffected > 0;
  } finally {
    await conn.close();
  }
};
