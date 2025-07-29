# Oracle Backend - Experience System

## Overview
This is a clean Oracle Database backend with Express.js that provides a complete experience management system for CV profiles.

## Architecture

### Database Structure
- **profiles**: User profile information (clean, no JSON CLOB fields)
- **experiences**: Work experience records with proper relational structure
- **projects**: Projects within experiences
- **project_tasks**: Individual tasks within projects

### Key Features
- ✅ Clean relational database design
- ✅ Proper foreign key relationships
- ✅ JSON string parsing from frontend
- ✅ Complete CRUD operations for experiences
- ✅ Multi-language support (FR/EN)

### API Endpoints
- `POST /api/profiles` - Create profile with experiences
- `PUT /api/profiles` - Update profile and experiences
- `GET /api/profiles/user` - Get user profile with experiences
- Experience management through relational system

### Data Flow
1. Frontend sends experience data as JSON strings
2. Backend parses JSON strings to arrays
3. Data is stored in relational tables
4. CV preview loads experiences from relational structure

## Production Ready
- No debugging logs
- Clean codebase
- Proper error handling
- Optimized for performance
