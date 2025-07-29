const connection = require("../config/oracle.config")
const oracledb = require("oracledb")
const Experience = require("./experience")
const Formation = require("./formation")

// Helper functions to load profile associations
const loadProfileCompetences = async (profileId) => {
  const conn = await connection();
  try {
    const result = await conn.execute(
      `SELECT c.id, c.competenceName, c.competenceName_en
       FROM competences c
       JOIN profile_competences pc ON c.id = pc.competence_id
       WHERE pc.profile_id = :profileId`,
      { profileId },
      { outFormat: oracledb.OBJECT }
    );
    return result.rows.map(row => ({
      id: row.ID,
      competenceName: row.COMPETENCENAME,
      competenceName_en: row.COMPETENCENAME_EN
    }));
  } finally {
    await conn.close();
  }
};

const loadProfileExpertiseLogicielles = async (profileId) => {
  const conn = await connection();
  try {
    const result = await conn.execute(
      `SELECT el.id, el.expertiseName, el.expertiseName_en
       FROM expertise_logicielles el
       JOIN profile_exp_logicielles pel ON el.id = pel.expertise_logicielle_id
       WHERE pel.profile_id = :profileId`,
      { profileId },
      { outFormat: oracledb.OBJECT }
    );
    return result.rows.map(row => ({
      id: row.ID,
      expertiseName: row.EXPERTISENAME,
      expertiseName_en: row.EXPERTISENAME_EN
    }));
  } finally {
    await conn.close();
  }
};

const loadProfileExpertiseMetiers = async (profileId) => {
  const conn = await connection();
  try {
    const result = await conn.execute(
      `SELECT em.id, em.expertiseName, em.expertiseName_en
       FROM expertise_metiers em
       JOIN profile_exp_metiers pem ON em.id = pem.expertise_metier_id
       WHERE pem.profile_id = :profileId`,
      { profileId },
      { outFormat: oracledb.OBJECT }
    );
    return result.rows.map(row => ({
      id: row.ID,
      expertiseName: row.EXPERTISENAME,
      expertiseName_en: row.EXPERTISENAME_EN
    }));
  } finally {
    await conn.close();
  }
};

const loadProfileExpertiseTechniques = async (profileId) => {
  const conn = await connection();
  try {
    const result = await conn.execute(
      `SELECT et.id, et.expertiseName, et.expertiseName_en
       FROM expertise_techniques et
       JOIN profile_exp_techniques pet ON et.id = pet.expertise_technique_id
       WHERE pet.profile_id = :profileId`,
      { profileId },
      { outFormat: oracledb.OBJECT }
    );
    return result.rows.map(row => ({
      id: row.ID,
      expertiseName: row.EXPERTISENAME,
      expertiseName_en: row.EXPERTISENAME_EN
    }));
  } finally {
    await conn.close();
  }
};

module.exports.createProfile = async (profileData) => {
  const conn = await connection()
  try {
    // Clean up foreign key references
    const poste_id = profileData.poste_id && profileData.poste_id !== "null" ? profileData.poste_id : null;
    const grade_id = profileData.grade_id && profileData.grade_id !== "null" ? profileData.grade_id : null;
    const metier_id = profileData.metier_id && profileData.metier_id !== "null" ? profileData.metier_id : null;
    const description = profileData.description === "undefined" ? null : profileData.description;

    const dataToInsert = {
      ...profileData,
      poste_id,
      grade_id,
      metier_id,
      description,
    }

    // Updated SQL to include all existing columns
    const insertSQL = `
      INSERT INTO profiles (
        id, user_id, cvLanguage, description, experienceYears,
        langues, poste_id, grade_id, metier_id, images,
        createdAt, updatedAt
      ) VALUES (
        :id, :user_id, :cvLanguage, :description, :experienceYears,
        :langues, :poste_id, :grade_id, :metier_id, :images,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
      )
    `
    await conn.execute(insertSQL, dataToInsert)
    await conn.commit()
  } catch (err) {
    throw err
  } finally {
    await conn.close()
  }
}

module.exports.getProfileByUserId = async (userId) => {
  const conn = await connection()
  try {
    const result = await conn.execute(
      `SELECT 
        p.*, 
        g.id as GRADE_ID, g.gradeName as GRADE_NAME, g.gradeName_en as GRADE_NAME_EN,
        m.id as METIER_ID, m.metierName as METIER_NAME, m.metierName_en as METIER_NAME_EN,
        pos.id as POSTE_ID, pos.posteName as POSTE_NAME, pos.posteName_en as POSTE_NAME_EN
      FROM profiles p
      LEFT JOIN grades g ON p.grade_id = g.id
      LEFT JOIN metiers m ON p.metier_id = m.id
      LEFT JOIN postes pos ON p.poste_id = pos.id
      WHERE p.user_id = :userId`,
      { userId },
      { outFormat: oracledb.OBJECT }
    )
    const profile = result.rows[0];
    if (profile) {
      // Load experiences from new relational tables
      const experiencesFr = await Experience.findByProfileAndLanguage(profile.ID, 'fr');
      const experiencesEn = await Experience.findByProfileAndLanguage(profile.ID, 'en');
      
      // Load formations from new relational tables
      const formationsFr = await Formation.findByProfileAndLanguage(profile.ID, 'fr');
      const formationsEn = await Formation.findByProfileAndLanguage(profile.ID, 'en');
      
      profile.expSignificatives = experiencesFr;
      profile.expSignificatives_en = experiencesEn;
      profile.formations = formationsFr;
      profile.formations_en = formationsEn;
      
      // Load competences and expertises from new relational tables
      profile.competences = await loadProfileCompetences(profile.ID);
      profile.expLogicielles = await loadProfileExpertiseLogicielles(profile.ID);
      profile.expMetiers = await loadProfileExpertiseMetiers(profile.ID);
      profile.expTechniques = await loadProfileExpertiseTechniques(profile.ID);
      
      // Parse other important fields that might need conversion
      if (profile.LANGUES) {
        try { profile.langues = JSON.parse(profile.LANGUES); } catch { profile.langues = {}; }
      }
      
      // Map Oracle uppercase column names to camelCase for frontend compatibility
      if (profile.EXPERIENCEYEARS !== undefined) {
        profile.experienceYears = profile.EXPERIENCEYEARS;
      }
    }
    return profile;
  } finally {
    await conn.close()
  }
}

module.exports.getProfileById = async (id) => {
  const conn = await connection()
  try {
    const result = await conn.execute(`SELECT * FROM profiles WHERE id = :id`, { id }, { outFormat: oracledb.OBJECT })
    const profile = result.rows[0];
    if (profile) {
      // Load experiences from new relational tables
      const experiencesFr = await Experience.findByProfileAndLanguage(profile.ID, 'fr');
      const experiencesEn = await Experience.findByProfileAndLanguage(profile.ID, 'en');
      
      // Load formations from new relational tables
      const formationsFr = await Formation.findByProfileAndLanguage(profile.ID, 'fr');
      const formationsEn = await Formation.findByProfileAndLanguage(profile.ID, 'en');
      
      profile.expSignificatives = experiencesFr;
      profile.expSignificatives_en = experiencesEn;
      profile.formations = formationsFr;
      profile.formations_en = formationsEn;
      
      // Load competences and expertises from new relational tables
      profile.competences = await loadProfileCompetences(profile.ID);
      profile.expLogicielles = await loadProfileExpertiseLogicielles(profile.ID);
      profile.expMetiers = await loadProfileExpertiseMetiers(profile.ID);
      profile.expTechniques = await loadProfileExpertiseTechniques(profile.ID);
      
      // Parse other important fields that might need conversion
      if (profile.LANGUES) {
        try { profile.langues = JSON.parse(profile.LANGUES); } catch { profile.langues = {}; }
      }
      
      // Map Oracle uppercase column names to camelCase for frontend compatibility
      if (profile.EXPERIENCEYEARS !== undefined) {
        profile.experienceYears = profile.EXPERIENCEYEARS;
      }
    }
    return profile;
  } finally {
    await conn.close()
  }
}

module.exports.updateProfile = async (id, profileData) => {
  const conn = await connection();
  try {
    // Clean up foreign key references
    const poste_id = profileData.poste_id && profileData.poste_id !== "null" ? profileData.poste_id : null;
    const grade_id = profileData.grade_id && profileData.grade_id !== "null" ? profileData.grade_id : null;
    const metier_id = profileData.metier_id && profileData.metier_id !== "null" ? profileData.metier_id : null;
    const description = profileData.description === "undefined" ? null : profileData.description;

    const dataToUpdate = {
      cvLanguage: profileData.cvLanguage,
      description,
      experienceYears: profileData.experienceYears,
      langues: profileData.langues,
      poste_id,
      grade_id,
      metier_id,
      images: profileData.images,
      id,
    };

    // Updated SQL to include experienceYears
    const updateSQL = `
      UPDATE profiles SET
        cvLanguage = :cvLanguage,
        description = :description,
        experienceYears = :experienceYears,
        langues = :langues,
        poste_id = :poste_id,
        grade_id = :grade_id,
        metier_id = :metier_id,
        images = :images,
        updatedAt = CURRENT_TIMESTAMP
      WHERE id = :id
    `;
    const result = await conn.execute(updateSQL, dataToUpdate);
    await conn.commit();
    return result.rowsAffected > 0;
  } catch (err) {
    throw err;
  } finally {
    await conn.close();
  }
}

module.exports.deleteProfile = async (id) => {
  const conn = await connection()
  try {
    const deleteSQL = "DELETE FROM profiles WHERE id = :id"
    const result = await conn.execute(deleteSQL, { id })
    await conn.commit()
    return result.rowsAffected > 0
  } finally {
    await conn.close()
  }
}

module.exports.getProfilesWithName = async (search) => {
  const conn = await connection()
  try {
    let query = `
      SELECT
        p.id,
        p.user_id,
        u.nom,
        u.prenom,
        u.email,
        g.gradeName as grade_name,
        m.metierName as metier_name
      FROM profiles p
      JOIN users u ON p.user_id = u.id
      LEFT JOIN grades g ON p.grade_id = g.id
      LEFT JOIN metiers m ON p.metier_id = m.id
    `

    const params = {}
    if (search) {
      query += ` WHERE UPPER(u.nom) LIKE UPPER(:search) OR UPPER(u.prenom) LIKE UPPER(:search)`
      params.search = `%${search}%`
    }

    const result = await conn.execute(query, params, { outFormat: oracledb.OBJECT })

    return result.rows.map((row) => ({
      id: row.ID,
      user: {
        id: row.USER_ID,
        nom: row.NOM,
        prenom: row.PRENOM,
        email: row.EMAIL,
      },
      grade: row.GRADE_NAME ? { name: row.GRADE_NAME } : null,
      metier: row.METIER_NAME ? { name: row.METIER_NAME } : null,
    }))
  } finally {
    await conn.close()
  }
}
