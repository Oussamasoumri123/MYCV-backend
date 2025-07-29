const Experience = require('../models/experience');
const Project = require('../models/project');
const ProjectTask = require('../models/projectTask');
const { v4: uuidv4 } = require('uuid');

// Get all experiences for a profile
const getExperiencesByProfile = async (req, res) => {
  try {
    const { profileId } = req.params;
    const { language = 'fr' } = req.query;

    const experiences = await Experience.findByProfileAndLanguage(profileId, language);
    
    res.status(200).json({
      success: true,
      data: experiences
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch experiences',
      error: error.message
    });
  }
};

// Create new experience with projects and tasks
const createExperience = async (req, res) => {
  try {
    const { profileId } = req.params;
    const { employeur, expposte, expperiode, projets, language = 'fr' } = req.body;

    if (!employeur || !expposte) {
      return res.status(400).json({
        success: false,
        message: 'Employeur and expposte are required'
      });
    }

    const experienceId = uuidv4();
    
    // Parse dates
    const expDateFrom = expperiode?.from ? new Date(expperiode.from) : null;
    const expDateTo = expperiode?.to === 'current' ? null : 
                     (expperiode?.to ? new Date(expperiode.to) : null);
    const isCurrent = expperiode?.to === 'current' ? 1 : 0;

    // Create experience
    await Experience.create({
      id: experienceId,
      profile_id: profileId,
      employeur,
      expposte,
      exp_date_from: expDateFrom,
      exp_date_to: expDateTo,
      is_current: isCurrent,
      language
    });

    // Create projects if provided
    if (projets && Array.isArray(projets)) {
      for (const projet of projets) {
        if (!projet.client) continue;

        const projectId = uuidv4();
        
        // Parse project dates
        const pjtDateFrom = projet.pjtperiode?.from ? new Date(projet.pjtperiode.from) : null;
        const pjtDateTo = projet.pjtperiode?.to === 'current' ? null :
                         (projet.pjtperiode?.to ? new Date(projet.pjtperiode.to) : null);
        const pjtIsCurrent = projet.pjtperiode?.to === 'current' ? 1 : 0;

        await Project.create({
          id: projectId,
          experience_id: experienceId,
          client: projet.client,
          contexte: projet.contexte || null,
          pjt_date_from: pjtDateFrom,
          pjt_date_to: pjtDateTo,
          is_current: pjtIsCurrent
        });

        // Create tasks if provided
        if (projet.taches && Array.isArray(projet.taches)) {
          await ProjectTask.createBulk(projectId, projet.taches);
        }
      }
    }

    // Return the created experience with all its data
    const createdExperience = await Experience.findByProfileAndLanguage(profileId, language);
    const newExperience = createdExperience.find(exp => exp.id === experienceId);

    res.status(201).json({
      success: true,
      message: 'Experience created successfully',
      data: newExperience
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to create experience',
      error: error.message
    });
  }
};

// Update experience
const updateExperience = async (req, res) => {
  try {
    const { experienceId } = req.params;
    const { employeur, expposte, expperiode, projets } = req.body;

    // Parse dates
    const expDateFrom = expperiode?.from ? new Date(expperiode.from) : null;
    const expDateTo = expperiode?.to === 'current' ? null : 
                     (expperiode?.to ? new Date(expperiode.to) : null);
    const isCurrent = expperiode?.to === 'current' ? 1 : 0;

    // Update experience
    await Experience.update(experienceId, {
      employeur,
      expposte,
      exp_date_from: expDateFrom,
      exp_date_to: expDateTo,
      is_current: isCurrent
    });

    // Update projects if provided
    if (projets && Array.isArray(projets)) {
      // Get existing projects
      const existingProjects = await Project.findByExperienceId(experienceId);
      const existingProjectIds = existingProjects.map(p => p.id);

      // Track which projects to keep
      const updatedProjectIds = [];

      for (const projet of projets) {
        if (!projet.client) continue;

        let projectId = projet.id;
        
        // Parse project dates
        const pjtDateFrom = projet.pjtperiode?.from ? new Date(projet.pjtperiode.from) : null;
        const pjtDateTo = projet.pjtperiode?.to === 'current' ? null :
                         (projet.pjtperiode?.to ? new Date(projet.pjtperiode.to) : null);
        const pjtIsCurrent = projet.pjtperiode?.to === 'current' ? 1 : 0;

        if (projectId && existingProjectIds.includes(projectId)) {
          // Update existing project
          await Project.update(projectId, {
            client: projet.client,
            contexte: projet.contexte || null,
            pjt_date_from: pjtDateFrom,
            pjt_date_to: pjtDateTo,
            is_current: pjtIsCurrent
          });
        } else {
          // Create new project
          projectId = uuidv4();
          await Project.create({
            id: projectId,
            experience_id: experienceId,
            client: projet.client,
            contexte: projet.contexte || null,
            pjt_date_from: pjtDateFrom,
            pjt_date_to: pjtDateTo,
            is_current: pjtIsCurrent
          });
        }

        updatedProjectIds.push(projectId);

        // Update tasks
        if (projet.taches && Array.isArray(projet.taches)) {
          await ProjectTask.createBulk(projectId, projet.taches);
        }
      }

      // Delete projects that were removed
      for (const projectId of existingProjectIds) {
        if (!updatedProjectIds.includes(projectId)) {
          await Project.delete(projectId);
        }
      }
    }

    res.status(200).json({
      success: true,
      message: 'Experience updated successfully'
    });
  } catch (error) {
    
    res.status(500).json({
      success: false,
      message: 'Failed to update experience',
      error: error.message
    });
  }
};

// Delete experience
const deleteExperience = async (req, res) => {
  try {
    const { experienceId } = req.params;

    await Experience.delete(experienceId);

    res.status(200).json({
      success: true,
      message: 'Experience deleted successfully'
    });
  } catch (error) {
    
    res.status(500).json({
      success: false,
      message: 'Failed to delete experience',
      error: error.message
    });
  }
};

// Bulk update experiences for a profile (used by the main profile update)
const updateProfileExperiences = async (req, res) => {
  try {
    const { profileId } = req.params;
    const { expSignificatives, expSignificatives_en } = req.body;

    // Update French experiences
    if (expSignificatives && Array.isArray(expSignificatives)) {
      await replaceExperiencesForProfile(profileId, expSignificatives, 'fr');
    }

    // Update English experiences
    if (expSignificatives_en && Array.isArray(expSignificatives_en)) {
      await replaceExperiencesForProfile(profileId, expSignificatives_en, 'en');
    }

    res.status(200).json({
      success: true,
      message: 'Profile experiences updated successfully'
    });
  } catch (error) {
    
    res.status(500).json({
      success: false,
      message: 'Failed to update profile experiences',
      error: error.message
    });
  }
};

// Helper function to replace all experiences for a profile in a language
const replaceExperiencesForProfile = async (profileId, experiences, language) => {
  try {
    // Get existing experiences
    const existingExperiences = await Experience.findByProfileAndLanguage(profileId, language);
    const existingIds = existingExperiences.map(exp => exp.id);

    // Track which experiences to keep
    const updatedIds = [];

    for (const exp of experiences) {
      if (!exp.employeur || !exp.expposte) continue;

      let experienceId = exp.id;

      // Parse dates
      const expDateFrom = exp.expperiode?.from ? new Date(exp.expperiode.from) : null;
      const expDateTo = exp.expperiode?.to === 'current' ? null : 
                       (exp.expperiode?.to ? new Date(exp.expperiode.to) : null);
      const isCurrent = exp.expperiode?.to === 'current' ? 1 : 0;

      if (experienceId && existingIds.includes(experienceId)) {
        // Update existing experience
        await Experience.update(experienceId, {
          employeur: exp.employeur,
          expposte: exp.expposte,
          exp_date_from: expDateFrom,
          exp_date_to: expDateTo,
          is_current: isCurrent
        });
      } else {
        // Create new experience
        experienceId = uuidv4();
        await Experience.create({
          id: experienceId,
          profile_id: profileId,
          employeur: exp.employeur,
          expposte: exp.expposte,
          exp_date_from: expDateFrom,
          exp_date_to: expDateTo,
          is_current: isCurrent,
          language
        });
      }

      updatedIds.push(experienceId);

      // Handle projects
      if (exp.projets && Array.isArray(exp.projets)) {
        const existingProjects = await Project.findByExperienceId(experienceId);
        const existingProjectIds = existingProjects.map(p => p.id);
        const updatedProjectIds = [];

        for (const projet of exp.projets) {
          if (!projet.client) continue;

          let projectId = projet.id;

          // Parse project dates
          const pjtDateFrom = projet.pjtperiode?.from ? new Date(projet.pjtperiode.from) : null;
          const pjtDateTo = projet.pjtperiode?.to === 'current' ? null :
                           (projet.pjtperiode?.to ? new Date(projet.pjtperiode.to) : null);
          const pjtIsCurrent = projet.pjtperiode?.to === 'current' ? 1 : 0;

          if (projectId && existingProjectIds.includes(projectId)) {
            // Update existing project
            await Project.update(projectId, {
              client: projet.client,
              contexte: projet.contexte || null,
              pjt_date_from: pjtDateFrom,
              pjt_date_to: pjtDateTo,
              is_current: pjtIsCurrent
            });
          } else {
            // Create new project
            projectId = uuidv4();
            await Project.create({
              id: projectId,
              experience_id: experienceId,
              client: projet.client,
              contexte: projet.contexte || null,
              pjt_date_from: pjtDateFrom,
              pjt_date_to: pjtDateTo,
              is_current: pjtIsCurrent
            });
          }

          updatedProjectIds.push(projectId);

          // Update tasks
          if (projet.taches && Array.isArray(projet.taches)) {
            await ProjectTask.createBulk(projectId, projet.taches);
          }
        }

        // Delete removed projects
        for (const projectId of existingProjectIds) {
          if (!updatedProjectIds.includes(projectId)) {
            await Project.delete(projectId);
          }
        }
      }
    }

    // Delete experiences that were removed
    for (const experienceId of existingIds) {
      if (!updatedIds.includes(experienceId)) {
        await Experience.delete(experienceId);
      }
    }
  } catch (error) {
    
    throw error;
  }
};

module.exports = {
  getExperiencesByProfile,
  createExperience,
  updateExperience,
  deleteExperience,
  updateProfileExperiences,
  replaceExperiencesForProfile
};
