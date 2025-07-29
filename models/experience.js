const connection = require('../config/oracle.config');
const oracledb = require('oracledb');

class Experience {
  constructor(data) {
    this.id = data.id;
    this.profile_id = data.profile_id;
    this.employeur = data.employeur;
    this.expposte = data.expposte;
    this.exp_date_from = data.exp_date_from;
    this.exp_date_to = data.exp_date_to;
    this.is_current = data.is_current;
    this.language = data.language;
    this.created_at = data.created_at;
    this.updated_at = data.updated_at;
  }

  // Get all experiences for a profile by language
  static async findByProfileAndLanguage(profileId, language) {
    let conn;
    try {
      conn = await connection();
      const result = await conn.execute(
        `SELECT e.*, 
                p.id as project_id, p.client, p.contexte, 
                p.pjt_date_from, p.pjt_date_to, p.is_current as project_is_current,
                t.id as task_id, t.task_description, t.task_order
         FROM experiences e
         LEFT JOIN projects p ON e.id = p.experience_id
         LEFT JOIN project_tasks t ON p.id = t.project_id
         WHERE e.profile_id = :profile_id AND e.language = :language
         ORDER BY e.exp_date_from DESC, p.pjt_date_from DESC, t.task_order ASC`,
        { profile_id: profileId, language: language }
      );

      const experiencesMap = new Map();
      
      result.rows.forEach(row => {
        const expId = row[0];
        
        // Initialize experience if not exists
        if (!experiencesMap.has(expId)) {
          experiencesMap.set(expId, {
            id: row[0],
            profile_id: row[1],
            employeur: row[2],
            expposte: row[3],
            exp_date_from: row[4],
            exp_date_to: row[5],
            is_current: row[6],
            language: row[7],
            created_at: row[8],
            updated_at: row[9],
            projets: new Map()
          });
        }

        const experience = experiencesMap.get(expId);
        const projectId = row[10]; // project_id

        // Add project if exists
        if (projectId && !experience.projets.has(projectId)) {
          experience.projets.set(projectId, {
            id: projectId,
            client: row[11],
            contexte: row[12],
            pjt_date_from: row[13],
            pjt_date_to: row[14],
            is_current: row[15],
            taches: []
          });
        }

        // Add task if exists
        if (row[16]) { // task_id
          const project = experience.projets.get(projectId);
          if (project) {
            project.taches.push({
              id: row[16],
              task_description: row[17],
              task_order: row[18]
            });
          }
        }
      });

      // Convert Maps to Arrays and format for frontend
      const experiences = Array.from(experiencesMap.values()).map(exp => ({
        ...exp,
        projets: Array.from(exp.projets.values()).map(project => ({
          ...project,
          taches: project.taches.map(task => task.task_description), // Return only description for compatibility
          pjtperiode: {
            from: project.pjt_date_from ? project.pjt_date_from.toISOString() : null,
            to: project.is_current ? 'current' : (project.pjt_date_to ? project.pjt_date_to.toISOString() : null)
          }
        })),
        expperiode: {
          from: exp.exp_date_from ? exp.exp_date_from.toISOString() : null,
          to: exp.is_current ? 'current' : (exp.exp_date_to ? exp.exp_date_to.toISOString() : null)
        }
      }));

      return experiences;
    } catch (error) {
      
      throw error;
    } finally {
      if (conn) await conn.close();
    }
  }

  // Create new experience
  static async create(experienceData) {
    let conn;
    try {
      conn = await connection();
      
      await conn.execute(
        `INSERT INTO experiences (id, profile_id, employeur, expposte, exp_date_from, exp_date_to, is_current, language)
         VALUES (:id, :profile_id, :employeur, :expposte, :exp_date_from, :exp_date_to, :is_current, :language)`,
        experienceData
      );

      await conn.commit();
      return experienceData.id;
    } catch (error) {
      
      throw error;
    } finally {
      if (conn) await conn.close();
    }
  }

  // Update experience
  static async update(id, experienceData) {
    let conn;
    try {
      conn = await connection();
      
      await conn.execute(
        `UPDATE experiences 
         SET employeur = :employeur, expposte = :expposte, exp_date_from = :exp_date_from,
             exp_date_to = :exp_date_to, is_current = :is_current, updated_at = CURRENT_TIMESTAMP
         WHERE id = :id`,
        { ...experienceData, id }
      );

      await conn.commit();
      return true;
    } catch (error) {
      
      throw error;
    } finally {
      if (conn) await conn.close();
    }
  }

  // Delete experience and cascade delete projects and tasks
  static async delete(id) {
    let conn;
    try {
      conn = await connection();
      
      // Delete tasks first
      await conn.execute(
        `DELETE FROM project_tasks 
         WHERE project_id IN (SELECT id FROM projects WHERE experience_id = :id)`,
        { id }
      );
      
      // Delete projects
      await conn.execute(
        `DELETE FROM projects WHERE experience_id = :id`,
        { id }
      );
      
      // Delete experience
      await conn.execute(
        `DELETE FROM experiences WHERE id = :id`,
        { id }
      );

      await conn.commit();
      return true;
    } catch (error) {
      
      throw error;
    } finally {
      if (conn) await conn.close();
    }
  }
}

module.exports = Experience;
