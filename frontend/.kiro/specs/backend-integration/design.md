# Backend Integration Design Document

## Overview

This design transforms the Athena HR application from a client-side demo into a full-stack application with a Node.js/Express backend, PostgreSQL database, real AI integration, and JWT-based authentication. The architecture follows modern best practices with clear separation of concerns, scalable data models, and secure API design.

## Architecture

### System Architecture

```mermaid
graph TB
    subgraph "Frontend (React)"
        UI[React Components]
        State[State Management]
        API[API Client]
    end
    
    subgraph "Backend (Node.js)"
        Auth[Auth Middleware]
        Routes[API Routes]
        Services[Business Logic]
        AI[AI Service]
    end
    
    subgraph "External Services"
        OpenAI[OpenAI API]
        Email[Email Service]
    end
    
    subgraph "Data Layer"
        DB[(MySQL)]
        Redis[(Redis Cache)]
    end
    
    UI --> API
    API --> Auth
    Auth --> Routes
    Routes --> Services
    Services --> AI
    Services --> DB
    Services --> Redis
    AI --> OpenAI
    Services --> Email
```

### Technology Stack

**Backend:**
- **Runtime**: Node.js 18+ with Express.js framework
- **Database**: MySQL 8.0+ for relational data with proper indexing
- **Caching**: Redis for session storage and performance optimization
- **Authentication**: JWT tokens with refresh token rotation
- **AI Integration**: OpenAI GPT-4 for resume analysis and chat
- **File Storage**: Local filesystem with future S3 migration path
- **Validation**: Joi for request validation and sanitization

**Development & Deployment:**
- **Environment Management**: dotenv for configuration
- **Database Migrations**: Knex.js for schema management
- **API Documentation**: Swagger/OpenAPI 3.0 specification
- **Testing**: Jest for unit tests, Supertest for API testing
- **Process Management**: PM2 for production deployment

## Components and Interfaces

### Authentication System

**JWT Token Structure:**
```javascript
{
  "sub": "user_id",
  "email": "user@example.com",
  "role": "recruiter",
  "iat": 1234567890,
  "exp": 1234567890
}
```

**Auth Middleware:**
- Validates JWT tokens on protected routes
- Handles token refresh logic
- Implements rate limiting per user
- Logs authentication events for security auditing

### API Endpoints

**Authentication Routes:**
```
POST /api/auth/register - User registration
POST /api/auth/login - User login
POST /api/auth/refresh - Token refresh
POST /api/auth/logout - User logout
GET /api/auth/profile - Get user profile
PUT /api/auth/profile - Update user profile
```

**Candidate Management Routes:**
```
GET /api/candidates - List candidates with pagination and filtering
POST /api/candidates - Create new candidate (with resume upload)
GET /api/candidates/:id - Get specific candidate details
PUT /api/candidates/:id - Update candidate information
DELETE /api/candidates/:id - Delete candidate
POST /api/candidates/:id/notes - Add notes to candidate
GET /api/candidates/:id/interviews - Get candidate interviews
POST /api/candidates/:id/interviews - Schedule new interview
```

**AI Integration Routes:**
```
POST /api/ai/analyze-resume - Analyze uploaded resume
POST /api/ai/chat - Send message to AI assistant
GET /api/ai/chat/history - Get chat history
POST /api/ai/generate-questions - Generate interview questions
```

### AI Service Integration

**Resume Analysis Pipeline:**
1. **Text Extraction**: Extract text from PDF/DOC files using pdf-parse or mammoth
2. **Structured Parsing**: Use OpenAI GPT-4 with structured prompts to extract:
   - Personal information (name, email, phone)
   - Work experience with dates and descriptions
   - Skills and technologies
   - Education background
3. **Scoring Algorithm**: Implement configurable scoring based on:
   - Skill relevance to job requirements
   - Experience level and progression
   - Education alignment
   - Career stability indicators
4. **Note Generation**: Create detailed analysis notes explaining the score

**Chat System:**
- **Context Management**: Maintain conversation context with candidate data
- **Streaming Responses**: Implement Server-Sent Events (SSE) for real-time chat
- **Prompt Engineering**: Design system prompts for HR-specific guidance
- **Fallback Handling**: Graceful degradation when AI services are unavailable

## Data Models

### User Model
```sql
CREATE TABLE users (
    id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    role VARCHAR(50) DEFAULT 'recruiter',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    last_login TIMESTAMP NULL,
    is_active BOOLEAN DEFAULT true
);
```

### Candidate Model
```sql
CREATE TABLE candidates (
    id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    user_id CHAR(36) NOT NULL,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(50),
    summary TEXT,
    resume_text LONGTEXT,
    resume_file_path VARCHAR(500),
    ai_score INTEGER CHECK (ai_score >= 0 AND ai_score <= 100),
    ai_notes TEXT,
    status VARCHAR(50) DEFAULT 'new',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_candidates_user_id (user_id),
    INDEX idx_candidates_status (status),
    INDEX idx_candidates_score (ai_score),
    INDEX idx_candidates_created (created_at)
);
```

### Interview Model
```sql
CREATE TABLE interviews (
    id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    candidate_id CHAR(36) NOT NULL,
    user_id CHAR(36) NOT NULL,
    scheduled_at TIMESTAMP NOT NULL,
    duration_minutes INTEGER DEFAULT 60,
    interview_type VARCHAR(50) DEFAULT 'phone_screen',
    status VARCHAR(50) DEFAULT 'scheduled',
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_interviews_candidate (candidate_id),
    INDEX idx_interviews_user (user_id),
    INDEX idx_interviews_scheduled (scheduled_at)
);
```

### Chat History Model
```sql
CREATE TABLE chat_messages (
    id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    user_id CHAR(36) NOT NULL,
    candidate_id CHAR(36) NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant')),
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE SET NULL,
    INDEX idx_chat_user_id (user_id),
    INDEX idx_chat_candidate_id (candidate_id),
    INDEX idx_chat_created (created_at)
);
```

## Error Handling

### API Error Response Format
```javascript
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input data",
    "details": {
      "field": "email",
      "reason": "Invalid email format"
    },
    "timestamp": "2024-01-15T10:30:00Z",
    "requestId": "req_123456"
  }
}
```

### Error Categories
- **Authentication Errors**: 401 Unauthorized, 403 Forbidden
- **Validation Errors**: 400 Bad Request with detailed field errors
- **Not Found Errors**: 404 with resource-specific messages
- **Rate Limiting**: 429 Too Many Requests with retry headers
- **Server Errors**: 500 Internal Server Error with sanitized messages
- **AI Service Errors**: Custom handling with fallback responses

### Logging Strategy
- **Request Logging**: All API requests with response times
- **Error Logging**: Detailed error context without sensitive data
- **AI Interaction Logging**: Track AI usage and performance metrics
- **Security Logging**: Authentication attempts and suspicious activity

## Testing Strategy

### Unit Testing
- **Service Layer**: Test business logic with mocked dependencies
- **Database Layer**: Test queries with test database
- **AI Integration**: Mock AI responses for consistent testing
- **Validation**: Test input validation and sanitization

### Integration Testing
- **API Endpoints**: Test complete request/response cycles
- **Authentication Flow**: Test login, token refresh, and logout
- **File Upload**: Test resume upload and processing pipeline
- **Database Transactions**: Test data consistency and rollbacks

### Performance Testing
- **Load Testing**: Simulate concurrent users with Artillery or k6
- **Database Performance**: Test query performance with large datasets
- **AI Response Times**: Monitor and optimize AI integration latency
- **Memory Usage**: Profile memory consumption under load

### Security Testing
- **Authentication**: Test JWT token security and expiration
- **Authorization**: Verify proper access control enforcement
- **Input Validation**: Test against injection attacks and XSS
- **File Upload Security**: Validate file types and scan for malware

## Deployment Considerations

### Environment Configuration
```javascript
// .env.example
NODE_ENV=production
PORT=3001
DATABASE_URL=mysql://user:pass@localhost:3306/athena_hr
REDIS_URL=redis://localhost:6379
JWT_SECRET=your-super-secret-jwt-key
JWT_REFRESH_SECRET=your-refresh-secret-key
OPENAI_API_KEY=your-openai-api-key
UPLOAD_DIR=./uploads
MAX_FILE_SIZE=10485760
CORS_ORIGIN=http://localhost:3000
```

### Database Setup
- **Migrations**: Automated schema migrations with rollback capability
- **Seeding**: Development data seeding for testing
- **Backup Strategy**: Regular automated backups with point-in-time recovery
- **Connection Pooling**: Optimized connection pool configuration

### Security Hardening
- **HTTPS Only**: Force HTTPS in production with HSTS headers
- **CORS Configuration**: Strict CORS policy for frontend domain
- **Rate Limiting**: Implement rate limiting per IP and per user
- **Input Sanitization**: Sanitize all user inputs to prevent attacks
- **File Upload Security**: Validate file types, scan uploads, limit sizes

### Monitoring and Observability
- **Health Checks**: Endpoint for load balancer health monitoring
- **Metrics Collection**: Track API response times, error rates, AI usage
- **Log Aggregation**: Centralized logging with structured log format
- **Alerting**: Automated alerts for errors, performance issues, security events