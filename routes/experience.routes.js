const express = require('express');
const router = express.Router();
const experienceController = require('../controllers/experience.controller');
const { authenticate } = require('../config/jwt.config');

// Get all experiences for a profile
router.get('/profile/:profileId', authenticate, experienceController.getExperiencesByProfile);

// Create new experience
router.post('/profile/:profileId', authenticate, experienceController.createExperience);

// Update experience
router.put('/:experienceId', authenticate, experienceController.updateExperience);

// Delete experience
router.delete('/:experienceId', authenticate, experienceController.deleteExperience);

// Bulk update experiences for a profile (used by profile update)
router.put('/profile/:profileId/bulk', authenticate, experienceController.updateProfileExperiences);

module.exports = router;
