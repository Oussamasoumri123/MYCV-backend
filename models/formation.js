const connection = require('../config/oracle.config');
const { v4: uuidv4 } = require('uuid');

class Formation {
  static async create(formationData) {
    const conn = await connection();
    try {
      const id = uuidv4();
      const now = new Date();
      
      await conn.execute(
        `INSERT INTO formations (
          id, profile_id, etablissement, diplome, language,
          createdAt, updatedAt
        ) VALUES (
          :id, :profile_id, :etablissement, :diplome, :language,
          :createdAt, :updatedAt
        )`,
        {
          id,
          profile_id: formationData.profile_id,
          etablissement: formationData.etablissement,
          diplome: formationData.diplome,
          language: formationData.language || 'fr',
          createdAt: now,
          updatedAt: now
        }
      );
      
      await conn.commit();
      return { id, ...formationData, createdAt: now, updatedAt: now };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      await conn.close();
    }
  }

  static async findByProfileAndLanguage(profileId, language = 'fr') {
    const conn = await connection();
    try {
      const result = await conn.execute(
        `SELECT 
          id,
          etablissement,
          diplome,
          language,
          createdAt,
          updatedAt
        FROM formations 
        WHERE profile_id = :profile_id AND language = :language
        ORDER BY createdAt DESC`,
        { profile_id: profileId, language }
      );

      return result.rows.map(row => ({
        id: row[0],
        type: row[1],           // Map etablissement to frontend's 'type' field
        libelle: row[2],        // Map diplome to frontend's 'libelle' field
        etablissement: row[1],  // Keep original field for backward compatibility
        diplome: row[2],        // Keep original field for backward compatibility
        language: row[3],
        createdAt: row[4],
        updatedAt: row[5]
      }));
    } catch (err) {
      throw err;
    } finally {
      await conn.close();
    }
  }

  static async update(id, formationData) {
    const conn = await connection();
    try {
      const now = new Date();
      
      await conn.execute(
        `UPDATE formations SET
          etablissement = :etablissement,
          diplome = :diplome,
          updatedAt = :updatedAt
        WHERE id = :id`,
        {
          id,
          etablissement: formationData.etablissement,
          diplome: formationData.diplome,
          updatedAt: now
        }
      );
      
      await conn.commit();
      return { id, ...formationData, updatedAt: now };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      await conn.close();
    }
  }

  static async delete(id) {
    const conn = await connection();
    try {
      const result = await conn.execute(
        `DELETE FROM formations WHERE id = :id`,
        { id }
      );
      
      await conn.commit();
      return result.rowsAffected > 0;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      await conn.close();
    }
  }

  static async replaceFormationsForProfile(profileId, formations, language = 'fr') {
    const conn = await connection();
    try {
      // Start transaction
      conn.autoCommit = false;

      // Delete existing formations for this profile and language
      await conn.execute(
        `DELETE FROM formations WHERE profile_id = :profile_id AND language = :language`,
        { profile_id: profileId, language }
      );

      // Insert new formations
      if (formations && formations.length > 0) {
        for (const formation of formations) {
          // Map frontend field names to backend field names
          // Prioritize the frontend updated values (type/libelle) over old database values
          const etablissement = formation.type || formation.etablissement || '';
          const diplome = formation.libelle || formation.diplome || '';
          
          // Validate required fields
          if (!etablissement || !diplome || etablissement.trim() === '' || diplome.trim() === '') {
            continue; // Skip invalid formations
          }
          
          const id = uuidv4();
          const now = new Date();

          await conn.execute(
            `INSERT INTO formations (
              id, profile_id, etablissement, diplome, language,
              createdAt, updatedAt
            ) VALUES (
              :id, :profile_id, :etablissement, :diplome, :language,
              :createdAt, :updatedAt
            )`,
            {
              id,
              profile_id: profileId,
              etablissement,
              diplome,
              language,
              createdAt: now,
              updatedAt: now
            }
          );
        }
      }

      await conn.commit();
      return true;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      // Reset autoCommit and close connection
      conn.autoCommit = true;
      await conn.close();
    }
  }
}

module.exports = Formation;
