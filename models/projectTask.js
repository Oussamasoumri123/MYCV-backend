const connection = require('../config/oracle.config');
const oracledb = require('oracledb');

class ProjectTask {
  constructor(data) {
    this.id = data.id;
    this.project_id = data.project_id;
    this.task_description = data.task_description;
    this.task_order = data.task_order;
    this.created_at = data.created_at;
    this.updated_at = data.updated_at;
  }

  // Get all tasks for a project
  static async findByProjectId(projectId) {
    let conn;
    try {
      conn = await connection();
      const result = await conn.execute(
        `SELECT * FROM project_tasks 
         WHERE project_id = :project_id 
         ORDER BY task_order ASC`,
        { project_id: projectId }
      );

      return result.rows.map(row => ({
        id: row[0],
        project_id: row[1],
        task_description: row[2],
        task_order: row[3],
        created_at: row[4],
        updated_at: row[5]
      }));
    } catch (error) {
      
      throw error;
    } finally {
      if (conn) await conn.close();
    }
  }

  // Create new task
  static async create(taskData) {
    let conn;
    try {
      conn = await connection();
      
      await conn.execute(
        `INSERT INTO project_tasks (id, project_id, task_description, task_order)
         VALUES (:id, :project_id, :task_description, :task_order)`,
        taskData
      );

      await conn.commit();
      return taskData.id;
    } catch (error) {
      
      throw error;
    } finally {
      if (conn) await conn.close();
    }
  }

  // Update task
  static async update(id, taskData) {
    let conn;
    try {
      conn = await connection();
      
      await conn.execute(
        `UPDATE project_tasks 
         SET task_description = :task_description, task_order = :task_order, updated_at = CURRENT_TIMESTAMP
         WHERE id = :id`,
        { ...taskData, id }
      );

      await conn.commit();
      return true;
    } catch (error) {
      
      throw error;
    } finally {
      if (conn) await conn.close();
    }
  }

  // Delete task
  static async delete(id) {
    let conn;
    try {
      conn = await connection();
      
      await conn.execute(
        `DELETE FROM project_tasks WHERE id = :id`,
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

  // Bulk create tasks for a project
  static async createBulk(projectId, tasks) {
    let conn;
    try {
      conn = await connection();
      
      // Delete existing tasks first
      await conn.execute(
        `DELETE FROM project_tasks WHERE project_id = :project_id`,
        { project_id: projectId }
      );

      // Insert new tasks
      for (let i = 0; i < tasks.length; i++) {
        if (tasks[i] && tasks[i].trim() !== '') {
          await conn.execute(
            `INSERT INTO project_tasks (id, project_id, task_description, task_order)
             VALUES (:id, :project_id, :task_description, :task_order)`,
            {
              id: require('uuid').v4(),
              project_id: projectId,
              task_description: tasks[i].trim(),
              task_order: i + 1
            }
          );
        }
      }

      await conn.commit();
      return true;
    } catch (error) {
      
      throw error;
    } finally {
      if (conn) await conn.close();
    }
  }

  // Reorder tasks for a project
  static async reorder(projectId, taskIds) {
    let conn;
    try {
      conn = await connection();
      
      for (let i = 0; i < taskIds.length; i++) {
        await conn.execute(
          `UPDATE project_tasks SET task_order = :order, updated_at = CURRENT_TIMESTAMP 
           WHERE id = :id AND project_id = :project_id`,
          {
            order: i + 1,
            id: taskIds[i],
            project_id: projectId
          }
        );
      }

      await conn.commit();
      return true;
    } catch (error) {
      
      throw error;
    } finally {
      if (conn) await conn.close();
    }
  }
}

module.exports = ProjectTask;
