const {
  createProfile,
  getProfileByUserId,
  getProfileById,
  updateProfile,
  deleteProfile,
  getProfilesWithName,
} = require("../models/profile")
const { getUserByEmail, getUserById } = require("../models/user")
const { sendNotificationMailForUpdatingForAllCollectionMembers } = require("../services/emailService")
const { replaceExperiencesForProfile } = require("./experience.controller")
const Formation = require("../models/formation")
const { v4: uuidv4 } = require("uuid")
const PDFDocument = require("pdfkit")
const archiver = require("archiver")
const fs = require("fs")
const path = require("path")
const nodemailer = require("nodemailer")
const connection = require("../config/oracle.config")

// Helper function to serialize Date objects in JSON data for Redux compatibility
const serializeDatesInObject = (obj) => {
  if (obj === null || obj === undefined) return obj;
  if (obj instanceof Date) return obj.toISOString();
  if (Array.isArray(obj)) return obj.map(serializeDatesInObject);
  if (typeof obj === 'object') {
    const serialized = {};
    for (const [key, value] of Object.entries(obj)) {
      serialized[key] = serializeDatesInObject(value);
    }
    return serialized;
  }
  return obj;
};

// Helper function to parse JSON and serialize any Date objects
const parseJsonWithDateSerialization = (jsonString) => {
  if (!jsonString) return null;
  try {
    const parsed = JSON.parse(jsonString);
    return serializeDatesInObject(parsed);
  } catch (error) {
    console.error('Error parsing JSON:', error);
    return null;
  }
};

// Helper functions for managing profile-expertise associations
const replaceProfileCompetences = async (profileId, competenceIds) => {
  if (!competenceIds || !Array.isArray(competenceIds)) return;
  
  const conn = await connection();
  try {
    // Remove existing associations
    const deleteResult = await conn.execute('DELETE FROM profile_competences WHERE profile_id = :profileId', { profileId });
    
    // Add new associations
    for (const competenceId of competenceIds) {
      if (competenceId) {
        const insertResult = await conn.execute(
          'INSERT INTO profile_competences (profile_id, competence_id) VALUES (:profileId, :competenceId)',
          { profileId, competenceId }
        );
      }
    }
    await conn.commit();
  } catch (error) {
    console.error('Error in replaceProfileCompetences:', error);
    throw error;
  } finally {
    await conn.close();
  }
};

const replaceProfileExpertiseLogicielles = async (profileId, expertiseIds) => {
  if (!expertiseIds || !Array.isArray(expertiseIds)) return;
  
  const conn = await connection();
  try {
    // Remove existing associations
    await conn.execute('DELETE FROM profile_exp_logicielles WHERE profile_id = :profileId', { profileId });
    
    // Add new associations
    for (const expertiseId of expertiseIds) {
      if (expertiseId) {
        await conn.execute(
          'INSERT INTO profile_exp_logicielles (profile_id, expertise_logicielle_id) VALUES (:profileId, :expertiseId)',
          { profileId, expertiseId }
        );
      }
    }
    await conn.commit();
  } finally {
    await conn.close();
  }
};

const replaceProfileExpertiseMetiers = async (profileId, expertiseIds) => {
  if (!expertiseIds || !Array.isArray(expertiseIds)) return;
  
  const conn = await connection();
  try {
    // Remove existing associations
    await conn.execute('DELETE FROM profile_exp_metiers WHERE profile_id = :profileId', { profileId });
    
    // Add new associations
    for (const expertiseId of expertiseIds) {
      if (expertiseId) {
        await conn.execute(
          'INSERT INTO profile_exp_metiers (profile_id, expertise_metier_id) VALUES (:profileId, :expertiseId)',
          { profileId, expertiseId }
        );
      }
    }
    await conn.commit();
  } finally {
    await conn.close();
  }
};

const replaceProfileExpertiseTechniques = async (profileId, expertiseIds) => {
  if (!expertiseIds || !Array.isArray(expertiseIds)) return;
  
  const conn = await connection();
  try {
    // Remove existing associations
    await conn.execute('DELETE FROM profile_exp_techniques WHERE profile_id = :profileId', { profileId });
    
    // Add new associations
    for (const expertiseId of expertiseIds) {
      if (expertiseId) {
        await conn.execute(
          'INSERT INTO profile_exp_techniques (profile_id, expertise_technique_id) VALUES (:profileId, :expertiseId)',
          { profileId, expertiseId }
        );
      }
    }
    await conn.commit();
  } finally {
    await conn.close();
  }
};

// Use your existing Mailtrap configuration
const transport = nodemailer.createTransport({
  host: "sandbox.smtp.mailtrap.io",
  port: 2525,
  auth: {
    user: process.env.MAILTRAP_USER,
    pass: process.env.MAILTRAP_PASS,
  },
})

// NEW: Get all profiles with statistics for dashboard
module.exports.getProfiles = async (req, res, next) => {
  let conn
  try {
    conn = await connection()

    // Get all profiles with complete data
    const profilesQuery = `
      SELECT 
        p.id as profile_id,
        p.user_id,
        p.cvlanguage,
        p.description,
        p.experienceyears,
        p.langues,
        p.formations,
        p.formations_en,
        p.expsignificatives,
        p.expsignificatives_en,
        p.images,
        p.createdat as profile_created,
        u.id as user_id,
        u.nom,
        u.prenom,
        u.email,
        u.telephone,
        u.flag,
        u.createdat as user_created,
        g.id as grade_id,
        g.gradename,
        g.gradename_en,
        m.id as metier_id,
        m.metiername,
        m.metiername_en,
        pos.id as poste_id,
        pos.postename,
        pos.postename_en
      FROM profiles p
      JOIN users u ON p.user_id = u.id
      LEFT JOIN grades g ON p.grade_id = g.id
      LEFT JOIN metiers m ON p.metier_id = m.id
      LEFT JOIN postes pos ON p.poste_id = pos.id
      ORDER BY u.createdat DESC
    `

    const profilesResult = await conn.execute(profilesQuery)

    // Get statistics
    const statsQueries = {
      activeProfiles: `SELECT COUNT(*) as count FROM users WHERE flag = 1`,
      archivedProfiles: `SELECT COUNT(*) as count FROM users WHERE flag = 0`,
      distinctGrades: `SELECT COUNT(DISTINCT id) as count FROM grades`,
      distinctPostes: `SELECT COUNT(DISTINCT id) as count FROM postes`,
      distinctMetiers: `SELECT COUNT(DISTINCT id) as count FROM metiers`,
    }

    const stats = {}
    for (const [key, query] of Object.entries(statsQueries)) {
      const result = await conn.execute(query)
      stats[key] = result.rows[0][0]
    }

    // Format profiles data
    const profiles = profilesResult.rows.map((row) => ({
      _id: row[0], // profile_id
      user_id: row[1],
      cvLanguage: row[2] || "fr",
      description: row[3],
      experienceYears: row[4],
      langues: parseJsonWithDateSerialization(row[5]) || {},
      formations: parseJsonWithDateSerialization(row[6]) || [],
      formations_en: parseJsonWithDateSerialization(row[7]) || [],
      expSignificatives: parseJsonWithDateSerialization(row[8]) || [],
      expSignificatives_en: parseJsonWithDateSerialization(row[9]) || [],
      images: row[10],
      createdAt: row[11],
      user: {
        _id: row[12], // user_id
        nom: row[13],
        prenom: row[14],
        email: row[15],
        telephone: row[16],
        flag: row[17] === 1,
        createdAt: row[18],
      },
      grade: row[19]
        ? {
            _id: row[19],
            id: row[19],
            gradeName: row[20],
            gradeName_en: row[21],
          }
        : null,
      metier: row[22]
        ? {
            _id: row[22],
            id: row[22],
            metierName: row[23],
            metierName_en: row[24],
          }
        : null,
      poste: row[25]
        ? {
            _id: row[25],
            id: row[25],
            name: row[26], // Note: using 'name' to match frontend expectations
            posteName: row[26],
            posteName_en: row[27],
          }
        : null,
    }))

    res.json({
      success: true,
      profiles,
      NbrProfileActive: stats.activeProfiles,
      NbrProfileArchive: stats.archivedProfiles,
      NbrGradeDistinct: stats.distinctGrades,
      NbrPosteDistinct: stats.distinctPostes,
      NbrMetierDistinct: stats.distinctMetiers,
    })
  } catch (error) {
    
    res.status(500).json({
      success: false,
      message: "Failed to fetch profiles data",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    })
  } finally {
    if (conn) await conn.close()
  }
}

// NEW: Get complete profile data for CV preview
module.exports.getProfileForPreview = async (req, res, next) => {
  let conn
  try {
    const profileId = req.params.profileId

    if (!profileId) {
      return res.status(400).json({
        success: false,
        message: "Profile ID is required",
      })
    }

    conn = await connection()

    // Get complete profile data with user, grade, metier, and poste information
    const query = `
      SELECT 
        p.id as profile_id,
        p.user_id,
        p.cvlanguage,
        p.description,
        p.experienceyears,
        p.langues,
        p.formations,
        p.formations_en,
        p.expsignificatives,
        p.expsignificatives_en,
        p.images,
        p.createdat as profile_created,
        u.id as user_id,
        u.nom,
        u.prenom,
        u.email,
        u.telephone,
        u.flag,
        g.id as grade_id,
        g.gradename,
        g.gradename_en,
        m.id as metier_id,
        m.metiername,
        m.metiername_en,
        pos.id as poste_id,
        pos.postename,
        pos.postename_en
      FROM profiles p
      JOIN users u ON p.user_id = u.id
      LEFT JOIN grades g ON p.grade_id = g.id
      LEFT JOIN metiers m ON p.metier_id = m.id
      LEFT JOIN postes pos ON p.poste_id = pos.id
      WHERE p.id = :profileId AND u.flag = 1
    `

    const result = await conn.execute(query, { profileId })

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Profile not found",
      })
    }

    const row = result.rows[0]

    // Format the response to match frontend expectations
    const profileData = {
      _id: row[0], // profile_id
      user_id: row[1],
      cvLanguage: row[2] || "fr",
      description: row[3],
      experienceYears: row[4],
      langues: parseJsonWithDateSerialization(row[5]) || {},
      formations: parseJsonWithDateSerialization(row[6]) || [],
      formations_en: parseJsonWithDateSerialization(row[7]) || [],
      expSignificatives: parseJsonWithDateSerialization(row[8]) || [],
      expSignificatives_en: parseJsonWithDateSerialization(row[9]) || [],
      images: row[10],
      createdAt: row[11],
      user: {
        _id: row[12], // user_id
        nom: row[13],
        prenom: row[14],
        email: row[15],
        telephone: row[16],
        flag: row[17] === 1,
      },
      grade: row[18]
        ? {
            _id: row[18],
            id: row[18],
            gradeName: row[19],
            gradeName_en: row[20],
          }
        : null,
      metier: row[21]
        ? {
            _id: row[21],
            id: row[21],
            metierName: row[22],
            metierName_en: row[23],
          }
        : null,
      poste: row[24]
        ? {
            _id: row[24],
            id: row[24],
            posteName: row[25],
            posteName_en: row[26],
          }
        : null,
    }

    // Get additional profile data (competences, expertises) if they exist in your database
    // You might need to add these queries based on your database structure

    res.json({
      success: true,
      profile: profileData,
    })
  } catch (error) {
    
    res.status(500).json({
      success: false,
      message: "Failed to fetch profile data",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    })
  } finally {
    if (conn) await conn.close()
  }
}

module.exports.getProfilesWithName = async (req, res, next) => {
  try {
    const { search } = req.query

    // Validate search parameter
    if (search && typeof search !== "string") {
      return res.status(400).json({
        success: false,
        message: "Search parameter must be a string",
      })
    }

    const profiles = await getProfilesWithName(search)

    if (!profiles || profiles.length === 0) {
      return res.status(404).json({
        success: false,
        message: "No profiles found",
        profiles: [],
      })
    }

    return res.json({
      success: true,
      count: profiles.length,
      profiles,
    })
  } catch (err) {
    

    if (err.errorNum === 904) {
      return res.status(500).json({
        success: false,
        message: "Database configuration error",
        details: "Please contact support",
      })
    }

    return res.status(500).json({
      success: false,
      message: "Failed to fetch profiles",
    })
  }
}

module.exports.addProfile = async (req, res, next) => {
  try {
    const userId = req.user.id
    const profileData = req.body

    const existingProfile = await getProfileByUserId(userId)
    if (existingProfile) {
      return res.status(400).json({ message: "Profile already exists for this user" })
    }

    const profileId = uuidv4()
    await createProfile({
      id: profileId,
      user_id: userId,
      cvLanguage: profileData.cvLanguage || "fr",
      description: profileData.description || null,
      experienceYears: profileData.experienceYears || null,
      langues: JSON.stringify(profileData.langues || { FR: false, IT: false, EN: false, DE: false, ES: false }),
      poste_id: profileData.poste_id || null,
      grade_id: profileData.grade_id || null,
      metier_id: profileData.metier_id || null,
      images: profileData.images || null,
    })

    // Handle experience data separately using the new system
    // Parse experience data if it comes as JSON string
    let expSignificativesFr = profileData.expSignificatives;
    let expSignificativesEn = profileData.expSignificatives_en;
    
    if (typeof expSignificativesFr === 'string') {
      try {
        expSignificativesFr = JSON.parse(expSignificativesFr);
      } catch (e) {
        expSignificativesFr = [];
      }
    }
    
    if (typeof expSignificativesEn === 'string') {
      try {
        expSignificativesEn = JSON.parse(expSignificativesEn);
      } catch (e) {
        expSignificativesEn = [];
      }
    }
    
    if (expSignificativesFr && Array.isArray(expSignificativesFr) && expSignificativesFr.length > 0) {
      try {
        await replaceExperiencesForProfile(profileId, expSignificativesFr, 'fr');
      } catch (error) {
        // Experience creation failed, but continue with profile creation
      }
    }
    
    if (expSignificativesEn && Array.isArray(expSignificativesEn) && expSignificativesEn.length > 0) {
      try {
        await replaceExperiencesForProfile(profileId, expSignificativesEn, 'en');
      } catch (error) {
        // Experience creation failed, but continue with profile creation
      }
    }

    // Handle formations data separately using the new system
    if (profileData.formations || profileData.formations_en) {
      try {
        await replaceFormationsForProfile(profileId, profileData.formations, profileData.formations_en);
      } catch (error) {
        // Formation creation failed, but continue with profile creation
      }
    }

    // Handle competences and expertises associations
    try {
      // Handle competences
      let competences = profileData.competences;
      if (typeof competences === 'string') {
        try {
          competences = JSON.parse(competences);
        } catch (e) {
          competences = null;
        }
      }
      if (competences && Array.isArray(competences)) {
        const competenceIds = competences.map(comp => 
          typeof comp === 'object' ? comp.id || comp._id : comp
        ).filter(id => id);
        await replaceProfileCompetences(profileId, competenceIds);
      }

      // Handle expertise logicielles (frontend sends as expLogicielles)
      let expLogicielles = profileData.expLogicielles;
      if (typeof expLogicielles === 'string') {
        try {
          expLogicielles = JSON.parse(expLogicielles);
        } catch (e) {
          expLogicielles = null;
        }
      }
      if (expLogicielles && Array.isArray(expLogicielles)) {
        const expertiseIds = expLogicielles.map(exp => 
          typeof exp === 'object' ? exp.id || exp._id : exp
        ).filter(id => id);
        await replaceProfileExpertiseLogicielles(profileId, expertiseIds);
      }

      // Handle expertise metiers (frontend sends as expMetiers)
      let expMetiers = profileData.expMetiers;
      if (typeof expMetiers === 'string') {
        try {
          expMetiers = JSON.parse(expMetiers);
        } catch (e) {
          expMetiers = null;
        }
      }
      if (expMetiers && Array.isArray(expMetiers)) {
        const expertiseIds = expMetiers.map(exp => 
          typeof exp === 'object' ? exp.id || exp._id : exp
        ).filter(id => id);
        await replaceProfileExpertiseMetiers(profileId, expertiseIds);
      }

      // Handle expertise techniques (frontend sends as expTechniques)
      let expTechniques = profileData.expTechniques;
      if (typeof expTechniques === 'string') {
        try {
          expTechniques = JSON.parse(expTechniques);
        } catch (e) {
          expTechniques = null;
        }
      }
      if (expTechniques && Array.isArray(expTechniques)) {
        const expertiseIds = expTechniques.map(exp => 
          typeof exp === 'object' ? exp.id || exp._id : exp
        ).filter(id => id);
        await replaceProfileExpertiseTechniques(profileId, expertiseIds);
      }
    } catch (error) {
      console.error('Error in competences/expertises processing:', error);
      // Expertise associations failed, but continue with profile creation
    }

    // Return the complete profile with associations
    const profileWithAssociations = await getProfileByUserId(profileData.user_id);
    
    res.status(201).json({
      message: "Profile created successfully",
      profileId,
      ...profileWithAssociations
    })
  } catch (err) {
    next(err)
  }
}

module.exports.getUserProfile = async (req, res, next) => {
  try {
    const userId = req.user.id
    const profile = await getProfileByUserId(userId)

    if (!profile) {
      return res.status(404).json({ message: "Profile not found" })
    }

    const formattedProfile = {
      ...profile,
      langues: profile.LANGUES ? JSON.parse(profile.LANGUES) : {},
      formations: profile.formations || [],
      formations_en: profile.formations_en || [],
      expSignificatives: profile.expSignificatives || [],
      expSignificatives_en: profile.expSignificatives_en || [],
      competences: profile.competences || [],
      expLogicielles: profile.expLogicielles || [],
      expMetiers: profile.expMetiers || [],
      expTechniques: profile.expTechniques || [],
      // Structure grade, metier, and poste objects for frontend compatibility
      grade: profile.GRADE_ID ? {
        _id: profile.GRADE_ID,
        gradeName: profile.GRADE_NAME,
        gradeName_en: profile.GRADE_NAME_EN
      } : null,
      metier: profile.METIER_ID ? {
        _id: profile.METIER_ID,
        metierName: profile.METIER_NAME,
        metierName_en: profile.METIER_NAME_EN
      } : null,
      poste: profile.POSTE_ID ? {
        _id: profile.POSTE_ID,
        posteName: profile.POSTE_NAME,
        posteName_en: profile.POSTE_NAME_EN
      } : null
    }

    res.json(formattedProfile)
  } catch (err) {
    next(err)
  }
}

module.exports.updateUserProfile = async (req, res, next) => {
  try {
    const userId = req.user.id
    const profile = await getProfileByUserId(userId)

    if (!profile) {
      return res.status(404).json({ message: "Profile not found" })
    }

    // Map frontend fields to DB columns and only send expected fields
    // Always extract the numeric id for poste, grade, and metier (handle both object and primitive cases)
    const getId = (val) => {
      if (!val) return null;
      if (typeof val === 'object' && val.id !== undefined) return val.id;
      return val;
    };

    // Check if poste has changed to automatically reset competences
    const newPosteId = getId(req.body.poste);
    const currentPosteId = profile.POSTE_ID;
    const posteHasChanged = newPosteId !== currentPosteId;

    const payload = {
      cvLanguage: req.body.cvLanguage,
      description: req.body.description,
      experienceYears: req.body.experienceYears,
      langues: JSON.stringify(req.body.langues),
      formations: JSON.stringify(req.body.formations),
      formations_en: JSON.stringify(req.body.formations_en),
      poste_id: newPosteId,
      grade_id: getId(req.body.grade),
      metier_id: getId(req.body.metier),
      images: req.body.images
    };
    
    // Update profile basic data (excluding experiences)
    const updated = await updateProfile(profile.ID, payload)

    if (!updated) {
      return res.status(400).json({ message: "Failed to update profile" })
    }

    // Update experiences using new relational system
    if (req.body.expSignificatives || req.body.expSignificatives_en) {
      if (req.body.expSignificatives && Array.isArray(req.body.expSignificatives)) {
        await replaceExperiencesForProfile(profile.ID, req.body.expSignificatives, 'fr');
      }
      
      if (req.body.expSignificatives_en && Array.isArray(req.body.expSignificatives_en)) {
        await replaceExperiencesForProfile(profile.ID, req.body.expSignificatives_en, 'en');
      }
    }

    // Update formations using new relational system
    if (req.body.formations || req.body.formations_en) {
      await replaceFormationsForProfile(profile.ID, req.body.formations, req.body.formations_en);
    }

    // Update competences and expertises associations
    try {
      // Handle competences - automatically clear when poste changes, or update if explicitly provided
      if (posteHasChanged) {
        // If poste has changed, clear all competences and expertises regardless of request body
        console.log(`Poste changed from ${currentPosteId} to ${newPosteId}, clearing competences and expertises`);
        await replaceProfileCompetences(profile.ID, []);
        await replaceProfileExpertiseLogicielles(profile.ID, []);
        await replaceProfileExpertiseMetiers(profile.ID, []);
        await replaceProfileExpertiseTechniques(profile.ID, []);
      } else {
        // Only update if explicitly provided and is an array with content
        if (req.body.competences !== undefined && Array.isArray(req.body.competences)) {
          const competenceIds = req.body.competences.map(comp => {
            if (typeof comp === 'object') {
              return comp._id || comp.id; // Handle both MongoDB (_id) and Oracle (id) formats
            }
            return comp;
          }).filter(id => id);
          await replaceProfileCompetences(profile.ID, competenceIds);
        }

        // Handle expertise logicielles - only update if explicitly provided and is an array
        if (req.body.expLogicielles !== undefined && Array.isArray(req.body.expLogicielles)) {
          const expertiseIds = req.body.expLogicielles.map(exp => {
            if (typeof exp === 'object') {
              return exp._id || exp.id; // Handle both MongoDB (_id) and Oracle (id) formats
            }
            return exp;
          }).filter(id => id);
          await replaceProfileExpertiseLogicielles(profile.ID, expertiseIds);
        }

        // Handle expertise metiers - only update if explicitly provided and is an array
        if (req.body.expMetiers !== undefined && Array.isArray(req.body.expMetiers)) {
          const expertiseIds = req.body.expMetiers.map(exp => {
            if (typeof exp === 'object') {
              return exp._id || exp.id; // Handle both MongoDB (_id) and Oracle (id) formats
            }
            return exp;
          }).filter(id => id);
          await replaceProfileExpertiseMetiers(profile.ID, expertiseIds);
        }

        // Handle expertise techniques - only update if explicitly provided and is an array
        if (req.body.expTechniques !== undefined && Array.isArray(req.body.expTechniques)) {
          const expertiseIds = req.body.expTechniques.map(exp => {
            if (typeof exp === 'object') {
              return exp._id || exp.id; // Handle both MongoDB (_id) and Oracle (id) formats
            }
            return exp;
          }).filter(id => id);
          await replaceProfileExpertiseTechniques(profile.ID, expertiseIds);
        }
      }
    } catch (error) {
      console.error('Error updating competences/expertises:', error);
      // Expertise associations failed, but continue with profile update
    }

    // Get and return the updated profile with the same formatting as getUserProfile
    const updatedProfile = await getProfileByUserId(userId);
    
    if (!updatedProfile) {
      return res.status(404).json({ message: "Profile not found after update" });
    }
    
    const formattedProfile = {
      _id: updatedProfile.ID,
      hasProfil: true,
      cvLanguage: updatedProfile.CVLANGUAGE || "fr",
      user: {
        _id: updatedProfile.USER_ID,
        id: updatedProfile.USER_ID
      },
      description: updatedProfile.DESCRIPTION,
      experienceYears: updatedProfile.EXPERIENCEYEARS,
      images: updatedProfile.IMAGES,
      langues: updatedProfile.LANGUES ? JSON.parse(updatedProfile.LANGUES) : {},
      formations: updatedProfile.formations || [],
      formations_en: updatedProfile.formations_en || [],
      expSignificatives: updatedProfile.expSignificatives || [],
      expSignificatives_en: updatedProfile.expSignificatives_en || [],
      competences: updatedProfile.competences || [],
      expLogicielles: updatedProfile.expLogicielles || [],
      expMetiers: updatedProfile.expMetiers || [],
      expTechniques: updatedProfile.expTechniques || [],
      // Structure grade, metier, and poste objects for frontend compatibility
      grade: updatedProfile.GRADE_ID ? {
        _id: updatedProfile.GRADE_ID,
        id: updatedProfile.GRADE_ID,
        gradeName: updatedProfile.GRADE_NAME,
        gradeName_en: updatedProfile.GRADE_NAME_EN
      } : null,
      metier: updatedProfile.METIER_ID ? {
        _id: updatedProfile.METIER_ID,
        id: updatedProfile.METIER_ID,
        metierName: updatedProfile.METIER_NAME,
        metierName_en: updatedProfile.METIER_NAME_EN
      } : null,
      poste: updatedProfile.POSTE_ID ? {
        _id: updatedProfile.POSTE_ID,
        id: updatedProfile.POSTE_ID,
        posteName: updatedProfile.POSTE_NAME,
        posteName_en: updatedProfile.POSTE_NAME_EN
      } : null
    };

    res.json(formattedProfile);
  } catch (err) {
    next(err)
  }
}

module.exports.deleteProfile = async (req, res, next) => {
  try {
    const userId = req.user.id
    const profile = await getProfileByUserId(userId)

    if (!profile) {
      return res.status(404).json({ message: "Profile not found" })
    }

    const deleted = await deleteProfile(profile.ID)

    if (!deleted) {
      return res.status(400).json({ message: "Failed to delete profile" })
    }

    res.json({ message: "Profile deleted successfully" })
  } catch (err) {
    next(err)
  }
}

// Generate PDF CV for a single profile
const generateProfilePDF = async (profile, user) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument()
      const chunks = []

      doc.on("data", (chunk) => chunks.push(chunk))
      doc.on("end", () => resolve(Buffer.concat(chunks)))
      doc.on("error", reject)

      // PDF Header with company branding
      doc.fontSize(20).text(`${user[1]} ${user[2]}`, 50, 50) // prenom nom
      doc.fontSize(12).text(`Email: ${user[3]}`, 50, 80) // email

      let yPosition = 120

      // Experience Years
      if (profile.EXPERIENCEYEARS) {
        doc.text(`Années d'expérience: ${profile.EXPERIENCEYEARS}`, 50, yPosition)
        yPosition += 20
      }

      // Description
      if (profile.DESCRIPTION) {
        doc.text("Description:", 50, yPosition)
        yPosition += 15
        doc.text(profile.DESCRIPTION, 50, yPosition, { width: 500 })
        yPosition += 60
      }

      // Languages
      if (profile.LANGUES) {
        try {
          const langues = JSON.parse(profile.LANGUES)
          const activeLanguages = Object.keys(langues).filter((lang) => langues[lang])
          if (activeLanguages.length > 0) {
            doc.text("Langues:", 50, yPosition)
            yPosition += 15
            doc.text(activeLanguages.join(", "), 50, yPosition)
            yPosition += 40
          }
        } catch (e) {
          // Error parsing languages, skip this section
        }
      }

      // Formations
      const formations = profile.CVLANGUAGE === "en" ? profile.FORMATIONS_EN : profile.FORMATIONS
      if (formations) {
        try {
          const formationsData = JSON.parse(formations)
          if (formationsData.length > 0 && formationsData[0].libelle) {
            doc.text("Formations:", 50, yPosition)
            yPosition += 15
            formationsData.forEach((formation) => {
              if (formation.libelle) {
                doc.text(`• ${formation.type}: ${formation.libelle}`, 50, yPosition)
                yPosition += 20
              }
            })
            yPosition += 20
          }
        } catch (e) {
          // Error parsing formations, skip this section
        }
      }

      // Significant Experience
      const experience = profile.CVLANGUAGE === "en" ? profile.EXPSIGNIFICATIVES_EN : profile.EXPSIGNIFICATIVES
      if (experience) {
        try {
          const expData = JSON.parse(experience)
          if (expData.length > 0) {
            doc.text("Expériences significatives:", 50, yPosition)
            yPosition += 15
            expData.forEach((exp) => {
              if (exp.description) {
                doc.text(`• ${exp.description}`, 50, yPosition, { width: 500 })
                yPosition += 30
              }
            })
          }
        } catch (e) {
          // Error parsing experience, skip this section
        }
      }

      doc.end()
    } catch (error) {
      reject(error)
    }
  })
}

// Create ZIP file with multiple CV PDFs
const createCVZip = async (emails, zipTitle) => {
  return new Promise(async (resolve, reject) => {
    try {
      const tempDir = path.join(__dirname, "../temp")
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true })
      }

      const zipPath = path.join(tempDir, `${zipTitle || "CVs"}_${uuidv4()}.zip`)
      const output = fs.createWriteStream(zipPath)
      const archive = archiver("zip", { zlib: { level: 9 } })

      output.on("close", () => resolve(zipPath))
      archive.on("error", reject)
      archive.pipe(output)

      // Generate PDF for each email
      for (const email of emails) {
        try {
          const user = await getUserByEmail(email)
          if (user) {
            const profile = await getProfileByUserId(user[0]) // user[0] is the ID

            if (profile) {
              const pdfBuffer = await generateProfilePDF(profile, user)
              const fileName = `${user[1]}_${user[2]}_CV.pdf` // prenom_nom_CV.pdf
              archive.append(pdfBuffer, { name: fileName })
            }
          }
        } catch (error) {
          // Continue with other profiles even if one fails
        }
      }

      archive.finalize()
    } catch (error) {
      reject(error)
    }
  })
}

// Send email with CV ZIP function
module.exports.sendEmailWithZip = async (req, res) => {
  try {
    const { recipients, subject, content, selectedProfile, titleJointe } = req.body

    if (!recipients || !selectedProfile || selectedProfile.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Recipients and selected profiles are required",
      })
    }

    // Create ZIP file with CVs
    const zipPath = await createCVZip(selectedProfile, titleJointe)

    // Send email with ZIP attachment using your existing transport
    const mailOptions = {
      from: process.env.OFFICIAL_EMAIL,
      to: recipients,
      subject: subject || "CVs des collaborateurs",
      text: content || "Veuillez trouver ci-joint les CVs demandés.",
      attachments: [
        {
          filename: `${titleJointe || "CVs"}.zip`,
          path: zipPath,
        },
      ],
    }

    await transport.sendMail(mailOptions)

    // Clean up temporary ZIP file after 5 seconds
    setTimeout(() => {
      if (fs.existsSync(zipPath)) {
        fs.unlinkSync(zipPath)
      }
    }, 5000)

    res.json({
      success: true,
      message: "Email sent successfully",
      profilesCount: selectedProfile.length,
    })
  } catch (error) {
    
    res.status(500).json({
      success: false,
      message: "Failed to send email",
      error: error.message,
    })
  }
}

// NEW: Notify users to update their profiles
module.exports.notifyUpdateAllInCollection = async (req, res, next) => {
  try {
    const { users } = req.body

    // Validate input
    if (!users || !Array.isArray(users) || users.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Users array is required and cannot be empty",
      })
    }

    // Validate user objects have required fields
    const invalidUsers = users.filter((user) => !user.email || !user.nom || !user.prenom)
    if (invalidUsers.length > 0) {
      return res.status(400).json({
        success: false,
        message: "All users must have email, nom, and prenom fields",
        invalidUsers,
      })
    }

    // Use your existing email service function
    await sendNotificationMailForUpdatingForAllCollectionMembers(users)

    res.json({
      success: true,
      message: "Notification emails sent successfully",
      usersNotified: users.length,
    })
  } catch (error) {
    
    res.status(500).json({
      success: false,
      message: "Failed to send notification emails",
      error: error.message,
    })
  }
}

// Single user notification (what frontend expects)
module.exports.notifyUpdate = async (req, res, next) => {
  try {
    const { email, nom, prenom } = req.body

    // Validate input
    if (!email || !nom || !prenom) {
      return res.status(400).json({
        success: false,
        message: "Email, nom et prénom sont requis",
      })
    }

    // Use your existing email service function - same as collection notifications
    const { sendNotificationMailForUpdating } = require("../services/emailService")
    await sendNotificationMailForUpdating(email, nom, prenom)

    res.status(200).json({
      success: true,
      message: `Notification envoyée avec succès à ${prenom.charAt(0).toUpperCase() + prenom.slice(1)} ${nom.toUpperCase()}`,
      data: {
        email: email,
        nom: nom,
        prenom: prenom,
      },
    })
  } catch (error) {
    
    res.status(500).json({
      success: false,
      message: "Erreur lors de l'envoi de la notification",
      error: process.env.NODE_ENV === "development" ? error.message : undefined,
    })
  }
}

// Archive profile (what frontend expects)
module.exports.updateUserFlag = async (req, res, next) => {
  let conn
  try {
    const profileId = req.params.id

    conn = await connection()

    const result = await conn.execute(
      `UPDATE users SET flag = 0, updatedAt = CURRENT_TIMESTAMP 
             WHERE id = (SELECT user_id FROM profiles WHERE id = :profileId)`,
      { profileId },
      { autoCommit: true },
    )

    if (result.rowsAffected === 0) {
      return res.status(404).json({ error: "Profile not found" })
    }

    res.json({ message: "Profile archived successfully" })
  } catch (error) {
    
    res.status(500).json({ error: "Internal server error" })
  } finally {
    if (conn) await conn.close()
  }
}

// Get archived profiles
module.exports.getArchivedProfiles = async (req, res, next) => {
  let conn
  try {
    const { search = "" } = req.query

    conn = await connection()

    let query = `
      SELECT DISTINCT
        p.id as profile_id,
        u.id as user_id,
        u.nom,
        u.prenom,
        u.email,
        u.telephone,
        u.flag,
        g.gradeName,
        pos.posteName,
        p.createdAt
      FROM profiles p
      JOIN users u ON p.user_id = u.id
      LEFT JOIN grades g ON p.grade_id = g.id
      LEFT JOIN postes pos ON p.poste_id = pos.id
      WHERE u.flag = 0
    `

    const binds = {}

    if (search) {
      query += ` AND (LOWER(u.nom) LIKE :search OR LOWER(u.prenom) LIKE :search)`
      binds.search = `%${search.toLowerCase()}%`
    }

    query += ` ORDER BY p.createdAt DESC`

    const result = await conn.execute(query, binds)

    const profiles = result.rows.map((row) => ({
      _id: row[0],
      user: {
        id: row[1],
        nom: row[2],
        prenom: row[3],
        email: row[4],
        telephone: row[5],
        flag: row[6] === 1,
      },
      grade: {
        gradeName: row[7],
      },
      poste: {
        name: row[8],
      },
      createdAt: row[9],
    }))

    res.json(profiles)
  } catch (error) {
    
    res.status(500).json({ error: "Internal server error" })
  } finally {
    if (conn) await conn.close()
  }
}

// Restore profile
module.exports.restoreProfile = async (req, res, next) => {
  let conn
  try {
    const profileId = req.params.id

    conn = await connection()

    const result = await conn.execute(
      `UPDATE users SET flag = 1, updatedAt = CURRENT_TIMESTAMP 
             WHERE id = (SELECT user_id FROM profiles WHERE id = :profileId)`,
      { profileId },
      { autoCommit: true },
    )

    if (result.rowsAffected === 0) {
      return res.status(404).json({ error: "Profile not found" })
    }

    res.json({ message: "Profile restored successfully" })
  } catch (error) {
    
    res.status(500).json({ error: "Internal server error" })
  } finally {
    if (conn) await conn.close()
  }
}

// Permanently delete profile
module.exports.deleteProfilePermanently = async (req, res, next) => {
  let conn
  try {
    const profileId = req.params.id

    conn = await connection()

    // Delete the profile and user permanently
    const result = await conn.execute(
      `DELETE FROM users WHERE id = (SELECT user_id FROM profiles WHERE id = :profileId)`,
      { profileId },
      { autoCommit: true },
    )

    if (result.rowsAffected === 0) {
      return res.status(404).json({ error: "Profile not found" })
    }

    res.json({ message: "Profile deleted permanently" })
  } catch (error) {
    
    res.status(500).json({ error: "Internal server error" })
  } finally {
    if (conn) await conn.close()
  }
}

// Replace formations for a profile
const replaceFormationsForProfile = async (profileId, formations, formations_en) => {
  try {
    // Handle French formations
    if (typeof formations === 'string') {
      formations = JSON.parse(formations);
    }
    if (formations && formations.length > 0) {
      await Formation.replaceFormationsForProfile(profileId, formations, 'fr');
    } else {
      await Formation.replaceFormationsForProfile(profileId, [], 'fr');
    }

    // Handle English formations
    if (typeof formations_en === 'string') {
      formations_en = JSON.parse(formations_en);
    }
    if (formations_en && formations_en.length > 0) {
      await Formation.replaceFormationsForProfile(profileId, formations_en, 'en');
    } else {
      await Formation.replaceFormationsForProfile(profileId, [], 'en');
    }

    return true;
  } catch (error) {
    throw error;
  }
};

module.exports.replaceFormationsForProfile = replaceFormationsForProfile;
