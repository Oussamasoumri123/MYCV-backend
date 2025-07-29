const connection = require('../config/oracle.config');
const Formation = require('../models/formation');

const migrateFormationsData = async () => {
  let conn;
  try {
    conn = await connection();
    
    // Check if FORMATIONS columns exist
    const columnCheck = await conn.execute(
      `SELECT column_name FROM user_tab_columns 
       WHERE table_name = 'PROFILES' AND column_name IN ('FORMATIONS', 'FORMATIONS_EN')`
    );
    
    if (columnCheck.rows.length === 0) {
      return;
    }
    
    // Get all profiles with formations data
    const profilesResult = await conn.execute(
      `SELECT id, formations, formations_en FROM profiles 
       WHERE formations IS NOT NULL OR formations_en IS NOT NULL`
    );
    
    for (const profile of profilesResult.rows) {
      const profileId = profile[0];
      const formationsFr = profile[1];
      const formationsEn = profile[2];
      
      // Migrate French formations
      if (formationsFr && formationsFr !== '[]') {
        try {
          let formations;
          // Handle JSON parsing
          if (typeof formationsFr === 'string') {
            formations = JSON.parse(formationsFr);
          } else {
            formations = formationsFr;
          }
          
          if (Array.isArray(formations) && formations.length > 0) {
            await Formation.replaceFormationsForProfile(profileId, formations, 'fr');
          }
        } catch (e) {
          // Skip parsing errors
        }
      }
      
      // Migrate English formations
      if (formationsEn && formationsEn !== '[]') {
        try {
          let formations;
          // Handle JSON parsing
          if (typeof formationsEn === 'string') {
            formations = JSON.parse(formationsEn);
          } else {
            formations = formationsEn;
          }
          
          if (Array.isArray(formations) && formations.length > 0) {
            await Formation.replaceFormationsForProfile(profileId, formations, 'en');
          }
        } catch (e) {
          // Skip parsing errors
        }
      }
    }
    
  } catch (error) {
    throw error;
  } finally {
    if (conn) await conn.close();
  }
};

// Export for use in migration or as standalone script
module.exports = { migrateFormationsData };

// Run if called directly
if (require.main === module) {
  migrateFormationsData().catch(() => process.exit(1));
}
