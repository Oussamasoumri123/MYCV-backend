const connection = require('../config/oracle.config');
const oracledb = require('oracledb');

class Project {
  constructor(data) {
    this.id = data.id;
    this.experience_id = data.experience_id;
    this.client = data.client;
    this.contexte = data.contexte;
    this.pjt_date_from = data.pjt_date_from;
    this.pjt_date_to = data.pjt_date_to;
    this.is_current = data.is_current;
    this.created_at = data.created_at;
    this.updated_at = data.updated_at;
  }

  // Get all projects for an experience
  static async findByExperienceId(experienceId) {
    let conn;
    try {
      conn = await connection();
      const result = await conn.execute(
        `SELECT p.*, 
                t.id as task_id, t.task_description, t.task_order
         FROM projects p
         LEFT JOIN project_tasks t ON p.id = t.project_id
         WHERE p.experience_id = :experience_id
         ORDER BY p.pjt_date_from DESC, t.task_order ASC`,
        { experience_id: experienceId }
      );

      const projectsMap = new Map();
      
      result.rows.forEach(row => {
        const projectId = row[0];
        
        // Initialize project if not exists
        if (!projectsMap.has(projectId)) {
          projectsMap.set(projectId, {
            id: row[0],
            experience_id: row[1],
            client: row[2],
            contexte: row[3],
            pjt_date_from: row[4],
            pjt_date_to: row[5],
            is_current: row[6],
            created_at: row[7],
            updated_at: row[8],
            taches: []
          });
        }

        const project = projectsMap.get(projectId);

        // Add task if exists
        if (row[9]) { // task_id
          project.taches.push({
            id: row[9],
            task_description: row[10],
            task_order: row[11]
          });
        }
      });

      // Convert Map to Array and format for frontend
      const projects = Array.from(projectsMap.values()).map(project => ({
        ...project,
        taches: project.taches.map(task => task.task_description), // Return only description for compatibility
        pjtperiode: {
          from: project.pjt_date_from,
          to: project.is_current ? 'current' : project.pjt_date_to
        }
      }));

      return projects;
    } catch (error) {
      
      throw error;
    } finally {
      if (conn) await conn.close();
    }
  }

  // Create new project
  static async create(projectData) {
    let conn;
    try {
      conn = await connection();
      
      await conn.execute(
        `INSERT INTO projects (id, experience_id, client, contexte, pjt_date_from, pjt_date_to, is_current)
         VALUES (:id, :experience_id, :client, :contexte, :pjt_date_from, :pjt_date_to, :is_current)`,
        projectData
      );

      await conn.commit();
      return projectData.id;
    } catch (error) {
      
      throw error;
    } finally {
      if (conn) await conn.close();
    }
  }

  // Update project
  static async update(id, projectData) {
    let conn;
    try {
      conn = await connection();
      
      await conn.execute(
        `UPDATE projects 
         SET client = :client, contexte = :contexte, pjt_date_from = :pjt_date_from,
             pjt_date_to = :pjt_date_to, is_current = :is_current, updated_at = CURRENT_TIMESTAMP
         WHERE id = :id`,
        { ...projectData, id }
      );

      await conn.commit();
      return true;
    } catch (error) {
      
      throw error;
    } finally {
      if (conn) await conn.close();
    }
  }

  // Delete project and cascade delete tasks
  static async delete(id) {
    let conn;
    try {
      conn = await connection();
      
      // Delete tasks first
      await conn.execute(
        `DELETE FROM project_tasks WHERE project_id = :id`,
        { id }
      );
      
      // Delete project
      await conn.execute(
        `DELETE FROM projects WHERE id = :id`,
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

module.exports = Project;
