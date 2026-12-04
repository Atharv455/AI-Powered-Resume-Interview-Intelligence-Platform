> **ARCHIVED — SUPERSEDED. Do not use.**
> This is the v1 draft spec (2026-10-04). It contains known contradictions (OCR, limits, guest scoring, hosting).
> The authoritative specification is [../PROJECT_SPEC.md](../PROJECT_SPEC.md). Kept only for history.

# AI-Powered Resume & Interview Intelligence Platform
## Product Specification Document

**Version:** 1.0  
**Date:** 2026-10-04  
**Status:** Architecture Phase

---

## Executive Summary

This project is a technically substantial, portfolio-grade full-stack application demonstrating production-ready engineering practices. It provides AI-powered career intelligence to help candidates understand their resume strength, match against job descriptions, identify skill gaps, and prepare for interviews through personalized mock interviews.

**Key differentiator:** This is not a simple LLM wrapper. It demonstrates:
- Full-stack architecture (React, Spring Boot, Python/FastAPI)
- Semantic search and embeddings (pgvector)
- RAG (Retrieval-Augmented Generation)
- Microservices architecture
- Security best practices (Spring Security + JWT)
- Cloud deployment (AWS) with cost-conscious fallback architecture
- Production-grade database design
- Docker containerization

---

## Product Vision

Build a career intelligence platform that transforms how candidates prepare for job applications by providing:

1. **Resume Intelligence**: Objective analysis of resume quality, structure, and ATS-compatibility
2. **Job Matching**: Semantic matching between resume and job descriptions
3. **Skill Gap Analysis**: Clear identification of matched, missing, and priority skills
4. **Interview Preparation**: AI-generated personalized interview questions based on candidate background
5. **Mock Interviews**: Interactive practice sessions with AI evaluation and feedback
6. **Career Dashboard**: Progress tracking and analytics

---

## Target Users

### Primary Users
- **Job Seekers**: Candidates preparing for technical interviews (software engineering, data science, etc.)
- **Students**: Computer science students building interview readiness
- **Career Changers**: Professionals transitioning into tech roles

### Secondary Users (Portfolio Context)
- **Technical Interviewers**: Evaluating the candidate's (your) technical depth
- **Recruiters**: Assessing project complexity and production readiness

---

## Core User Flows

### 1. Guest User Flow (First-Time Visitor)

```
Landing Page
    ↓
"Analyze My Resume — Free" CTA
    ↓
Upload Resume (PDF)
    ↓
Processing & Analysis
    ↓
Basic Analysis Results
    • Resume Score (e.g., 82/100)
    • Strengths Detected
    • Basic Improvement Suggestions
    • Extracted Skills/Experience/Education
    ↓
Call-to-Action: "Want Complete Career Analysis?"
    ↓
[Create Free Account] or [Login]
```

**Design Principle**: No forced authentication. The product must demonstrate immediate value. An interviewer visiting the live demo should experience the core functionality without creating an account.

---

### 2. Registered User Flow

```
Login/Registration
    ↓
Dashboard (Overview)
    ↓
Resume Management
    • Upload/Replace Resume
    • View Extracted Data
    • Correct AI Extractions
    ↓
Job Description Analysis
    • Paste JD
    • Extract Requirements
    • Categorize Skills
    ↓
Semantic Job Matching
    • Resume ↔ JD Comparison
    • Match Score (e.g., 78%)
    ↓
Skill Gap Analysis
    • Matched Skills ✓
    • Partial Matches ⚠
    • Missing Skills ✗
    • Priority Recommendations
    ↓
Interview Question Generation
    • Technical Questions
    • Resume-Based Questions
    • Project-Based Questions
    • Follow-up Questions
    ↓
Mock Interview
    • Question Presentation
    • Answer Collection
    • AI Evaluation
    • Feedback & Scoring
    ↓
Analytics & History
    • Progress Tracking
    • Score Trends
    • Saved Analyses
```

---

## Functional Requirements

### FR1: Landing Page
- **FR1.1**: Display clear value proposition
- **FR1.2**: Explain core features and AI capabilities
- **FR1.3**: Prominent "Analyze My Resume — Free" CTA
- **FR1.4**: Secondary Login/Register CTAs
- **FR1.5**: Professional, accessible UI (mobile-responsive)

---

### FR2: Guest Resume Analysis

#### FR2.1: PDF Upload
- Accept PDF files only
- Maximum size: 5MB (configurable)
- MIME type validation
- File corruption detection
- Reject non-PDF formats with clear error message

#### FR2.2: Resume Processing
- Extract text from PDF (handle both text-based and OCR-required PDFs)
- Detect resume sections:
  - Contact information
  - Education
  - Work experience
  - Projects
  - Skills
  - Certifications
- Parse structured data from each section

#### FR2.3: Basic Analysis Output
- **Resume Score**: Transparent score out of 100
  - Structure quality (e.g., 15%)
  - Skill presence (e.g., 25%)
  - Experience relevance (e.g., 20%)
  - Project presence (e.g., 15%)
  - Education/certifications (e.g., 10%)
  - Keyword density (e.g., 15%)
- **Strengths**: List of detected positive attributes
- **Improvement Suggestions**: Actionable recommendations
- **Extracted Data Preview**: Show skills, education, experience detected

#### FR2.4: Guest Limit Enforcement
- **Limit**: ONE free basic analysis per anonymous user
- **Enforcement Mechanism**: 
  - Secure signed cookie/session (primary)
  - IP-based rate limiting (secondary)
  - Browser fingerprinting signal (optional abuse detection only)
- **Privacy-conscious**: No unnecessary personal data collection
- **Transparent**: Clear message when limit reached

---

### FR3: Authentication & Authorization

#### FR3.1: User Registration
- Email + password registration
- Email verification (optional for MVP, recommended for production)
- Password requirements:
  - Minimum 8 characters
  - At least one uppercase, one lowercase, one digit
  - No common passwords (implement basic check)
- Privacy policy acceptance

#### FR3.2: User Login
- Email + password authentication
- JWT token issuance
- Refresh token mechanism
- "Remember me" functionality (optional)
- Password reset flow (email-based)

#### FR3.3: Authorization
- Role-based access control (RBAC):
  - **GUEST**: Limited analysis access
  - **USER**: Full feature access
  - **ADMIN**: System monitoring (minimal)
- Secure session management
- Token expiration handling

---

### FR4: Resume Management (Registered Users)

#### FR4.1: Resume Upload & Storage
- Upload resume (replace existing)
- Store resume securely (encrypted at rest)
- Associate resume with user account
- Version tracking (optional enhancement)

#### FR4.2: Extracted Data Review
- Display all extracted information:
  - Skills (categorized: programming, frameworks, tools, soft skills)
  - Education (degree, institution, year, GPA)
  - Experience (company, role, duration, responsibilities)
  - Projects (title, description, technologies, outcomes)
  - Certifications (name, issuer, date)
- Allow user corrections to extracted data
- Save corrected data for improved matching

#### FR4.3: Resume Analytics
- View resume score history
- Track improvements over time
- Compare versions (if versioning implemented)

---

### FR5: Job Description Analysis

#### FR5.1: JD Input
- Paste job description text
- Optional: Upload JD as file (.txt, .pdf, .docx) if technically justified
- Character limit: 10,000 (configurable)

#### FR5.2: JD Parsing & Structuring
- Extract structured data:
  - **Required Skills**: Must-have skills explicitly stated
  - **Preferred Skills**: Nice-to-have skills
  - **Experience Requirements**: Years, seniority level
  - **Education Requirements**: Degree requirements
  - **Technologies**: Specific tools, languages, frameworks
  - **Responsibilities**: Key job duties
  - **Company Information**: Industry, size, culture (if mentioned)
- Categorize skills by domain:
  - Programming languages
  - Frameworks/libraries
  - Databases
  - Cloud platforms
  - DevOps tools
  - Soft skills

#### FR5.3: JD Storage
- Save analyzed JDs
- Associate with user account
- Allow multiple JD storage
- Display JD list with metadata (company, role, date analyzed)

---

### FR6: Semantic Job Matching

#### FR6.1: Embedding Generation
- Generate embeddings for:
  - Resume content (full text and section-wise)
  - Job description (full text and requirement-wise)
  - Skills (individual skill embeddings)
  - Projects (individual project embeddings)
- Use consistent embedding model (e.g., sentence-transformers/all-MiniLM-L6-v2)
- Store embeddings in pgvector-enabled PostgreSQL

#### FR6.2: Similarity Calculation
- Compute cosine similarity between:
  - Resume ↔ JD (overall match)
  - Resume skills ↔ JD required skills
  - Resume experience ↔ JD responsibilities
  - Resume projects ↔ JD technology stack
- Aggregate similarity scores with weighted formula:
  - Required skills match: 40%
  - Experience relevance: 30%
  - Project relevance: 20%
  - Education/certifications: 10%

#### FR6.3: Match Score Presentation
- Overall match percentage (e.g., 78%)
- Breakdown by category
- Visual representation (progress bars, charts)
- Explanation of score components

#### FR6.4: Semantic Understanding
- Recognize related concepts:
  - "Spring Boot" ↔ "Spring Framework REST APIs"
  - "React.js" ↔ "React with hooks"
  - "PostgreSQL" ↔ "Relational database experience"
  - "AWS" ↔ "Cloud deployment experience"
- Use embeddings to detect semantic similarity beyond exact keyword matching

---

### FR7: Skill Gap Analysis

#### FR7.1: Skill Categorization
For each skill in the JD, classify as:
- **Matched** ✓: Present in resume with high confidence
- **Partially Matched** ⚠: Related skill present but not exact match
- **Missing** ✗: Not found in resume

#### FR7.2: Priority Assignment
Assign priority based on:
- Skill frequency in JD (mentioned multiple times = high priority)
- Marked as "required" vs "preferred"
- Industry standard importance (e.g., for backend role: SQL > specific ORM)

Priority levels:
- **HIGH**: Critical required skills missing/weak
- **MEDIUM**: Important preferred skills missing
- **LOW**: Nice-to-have skills missing

#### FR7.3: Skill Gap Report
Display:
```
JOB MATCH: 78%

✓ MATCHED SKILLS (12)
  • Java
  • Spring Boot
  • REST APIs
  • PostgreSQL
  • Git
  • ...

⚠ PARTIAL MATCHES (3)
  • Docker (you have: basic containerization experience)
  • AWS (you have: cloud deployment, but not AWS-specific)
  • Microservices (you have: REST APIs, but not explicit microservices architecture)

✗ MISSING SKILLS (5)
  HIGH PRIORITY:
    • Kubernetes
    • CI/CD (Jenkins/GitHub Actions)
  
  MEDIUM PRIORITY:
    • GraphQL
    • Redis
  
  LOW PRIORITY:
    • Terraform
```

#### FR7.4: Improvement Recommendations
- Suggest specific learning resources (optional enhancement)
- Prioritize skill acquisition order
- Estimate time to bridge gap (optional)

---

### FR8: ATS-Style Resume Analysis

#### FR8.1: Scoring Model
**Transparent scoring formula** (example weights, to be refined):

| Category | Weight | Criteria |
|----------|--------|----------|
| Required Skill Coverage | 35% | % of JD required skills found in resume |
| Relevant Experience | 20% | Years of experience match, role relevance |
| Project Relevance | 15% | Projects align with JD technologies |
| Resume Structure | 10% | Clear sections, readable format, no errors |
| Keyword Coverage | 10% | Important keywords present (not stuffing) |
| Education/Qualifications | 10% | Degree and certifications match requirements |

#### FR8.2: Score Explanation
For each category, provide:
- Score (e.g., 32/35 for skill coverage)
- Justification (e.g., "11 of 12 required skills matched")
- Improvement suggestions

#### FR8.3: ATS Best Practices Check
- Section headers clearly labeled
- No complex formatting (tables, graphics in critical sections)
- Standard fonts
- Machine-readable text (not scanned images without OCR)
- Contact information present
- Consistent date formatting

**Important**: This is labeled "ATS-Style Analysis" — it does NOT claim to replicate proprietary ATS algorithms. It demonstrates understanding of ATS principles.

---

### FR9: AI Interview Question Generation

#### FR9.1: Question Types
Generate personalized questions:

1. **Technical Questions**: Based on skills listed in resume
   - Example: "Explain the difference between JWT and session-based authentication, since you've implemented both."

2. **Resume-Based Questions**: About specific experiences
   - Example: "You mentioned leading a team of 3 developers. How did you handle conflicts?"

3. **Project-Based Questions**: Deep dives into listed projects
   - Example: "Walk me through the architecture of your e-commerce platform project."

4. **Job-Specific Questions**: Aligned with JD requirements
   - Example: "This role requires Kubernetes experience. How would you approach migrating a monolith to microservices?"

5. **Behavioral Questions**: STAR method preparation
   - Example: "Tell me about a time you faced a critical production bug. How did you resolve it?"

6. **Follow-up Questions**: Multi-level depth
   - Main: "How did you implement authentication in your project?"
   - Follow-up: "Why did you choose JWT over sessions?"
   - Deep follow-up: "How would you protect JWT tokens from XSS and CSRF attacks?"

#### FR9.2: RAG Integration
- Retrieve relevant context from:
  - Candidate's resume sections
  - Candidate's project descriptions
  - Job description requirements
  - General interview question knowledge base (optional)
- Provide retrieved context to LLM
- Generate questions grounded in candidate's actual experience
- **Never invent experience** not present in resume

#### FR9.3: Question Presentation
- Display questions one at a time (mock interview mode)
- Show all questions (preparation mode)
- Categorize by type
- Indicate difficulty level (Junior/Mid/Senior aligned)
- Configurable number of questions per session

---

### FR10: Mock Interview System

#### FR10.1: Interview Session Flow
```
Start Mock Interview
    ↓
Select Job Description (optional: use specific JD for context)
    ↓
Generate Question Set (e.g., 10 questions)
    ↓
For each question:
    Display Question
        ↓
    Candidate Types Answer (text input, 3000 char limit)
        ↓
    Submit Answer
        ↓
    AI Evaluation & Feedback
        ↓
    Display Score & Suggestions
        ↓
    [Next Question]
    ↓
Interview Complete
    ↓
Overall Performance Summary
```

#### FR10.2: Answer Evaluation Criteria
Evaluate each answer on:
- **Technical Correctness** (0-10): Is the answer factually accurate?
- **Completeness** (0-10): Did the answer address all parts of the question?
- **Clarity** (0-10): Was the explanation clear and well-structured?
- **Relevance** (0-10): Did the answer stay on topic?

**Aggregate Score**: Average of categories (0-10 scale, converted to percentage)

#### FR10.3: Feedback Generation
For each answer, provide:
- Score breakdown by category
- **What was good**: Positive aspects of the answer
- **What was missing**: Gaps in the response
- **How to improve**: Specific, actionable suggestions
- **Example improved answer**: (optional) Show a better formulation

#### FR10.4: Session Analytics
After interview completion:
- Overall interview score (average across all questions)
- Category breakdowns (technical accuracy, clarity, etc.)
- Strengths identified
- Areas for improvement
- Comparison to previous sessions (if any)

---

### FR11: RAG (Retrieval-Augmented Generation) System

#### FR11.1: RAG Pipeline Architecture
```
Knowledge Sources:
  • Candidate Resume (chunked by sections)
  • Candidate Projects (each project as separate chunks)
  • Job Description (chunked by requirements)
  • Interview Question Context (optional knowledge base)
    ↓
Chunking Strategy:
  • Resume: By section (Education, Experience, Projects, Skills)
  • Projects: One chunk per project (or split if >500 tokens)
  • JD: By requirement category
    ↓
Embedding Generation:
  • Use sentence-transformers model
  • Store in pgvector
    ↓
Query Processing:
  • User question or generation prompt
  • Convert to embedding
    ↓
Retrieval:
  • Vector similarity search (cosine similarity)
  • Top-K relevant chunks (K=5 default)
  • Similarity threshold: 0.6 (filter low-relevance)
    ↓
Context Assembly:
  • Rank retrieved chunks
  • Concatenate relevant context
  • Add source attribution
    ↓
LLM Prompt:
  • System instruction
  • Retrieved context
  • User question
    ↓
LLM Response:
  • Generate answer grounded in context
  • Include citations (which resume section/project)
    ↓
Validation:
  • Verify response doesn't hallucinate
  • Check response references provided context
```

#### FR11.2: RAG Quality Metrics
- **Retrieval Precision**: Are retrieved chunks relevant?
- **Retrieval Recall**: Were all relevant chunks retrieved?
- **Answer Groundedness**: Does LLM answer use provided context?
- **Hallucination Detection**: Does answer invent facts not in context?

#### FR11.3: RAG Use Cases in Application
1. **Interview Question Generation**: Retrieve relevant resume sections to ground questions
2. **Answer Evaluation**: Retrieve candidate's stated experience to verify answer consistency
3. **Skill Gap Explanation**: Retrieve JD requirements and resume skills for comparison
4. **Resume Improvement Suggestions**: Retrieve best practices and candidate's current content

---

### FR12: Candidate Dashboard

#### FR12.1: Dashboard Overview
Display at-a-glance metrics:
- **Resume Health**: Current resume score (e.g., 82/100)
- **Latest Job Match**: Most recent JD match score (e.g., 78%)
- **Interview Readiness**: Aggregate preparedness score (e.g., 74%)
- **Skill Progress**: Number of skills improved/learned

#### FR12.2: Skill Gap Summary
- **Top Missing Skills** (priority-ordered):
  1. Kubernetes (HIGH)
  2. Docker (HIGH)
  3. GraphQL (MEDIUM)
- **Recommended Actions**: Clear next steps

#### FR12.3: Recent Activity
- Last 5 analyses (resume scores, JD matches)
- Last 3 mock interviews (scores, dates)
- Skill additions over time

#### FR12.4: Performance Trends
- Resume score over time (line chart)
- Interview scores over time (line chart)
- Skills matched vs. missing (bar chart)
- Job match scores across multiple JDs (comparison)

#### FR12.5: Saved Items
- Saved resumes (list with dates)
- Saved job descriptions (list with company/role)
- Interview session history (list with scores)

---

## Access Levels

### 1. GUEST (Unauthenticated User)

**Can:**
- View landing page
- Upload ONE resume
- Receive ONE basic analysis:
  - Resume score
  - Strengths
  - Basic suggestions
  - Extracted data preview (skills, education, experience)

**Cannot:**
- Save analysis history
- Analyze job descriptions
- Perform semantic matching
- Generate interview questions
- Take mock interviews
- Access dashboard
- View analytics

**Enforcement:**
- Secure signed cookie (primary)
- IP rate limiting (secondary)
- Clear "Create Account to Continue" message after limit

---

### 2. REGISTERED USER (Authenticated User)

**Can:**
- All guest features (no limit)
- Save and manage resume
- Correct extracted information
- Analyze unlimited job descriptions
- Perform semantic matching (Resume ↔ JD)
- View detailed skill gap analysis
- Generate personalized interview questions
- Take mock interviews
- Receive answer evaluations and feedback
- Access candidate dashboard
- View analytics and trends
- Save multiple JD analyses
- View analysis history

**Usage Limits (Configurable):**
- Resume analyses per month: 10 (example, configurable)
- Mock interview sessions per month: 5 (example, configurable)
- Interview questions per session: 15 (example, configurable)
- Resume file size: 5MB
- JD text length: 10,000 characters

**Cannot:**
- Access other users' data
- Perform administrative functions

---

### 3. ADMIN (System Administrator)

**Can:**
- Monitor system health metrics
- View aggregate usage statistics (no individual PII)
- Manage feature flags (if implemented)
- Access system logs (sanitized, no secrets)
- View API performance metrics
- Manage user roles (if needed)

**Cannot:**
- Access individual user resume content (privacy protection)
- Modify user data without audit trail
- Bypass security controls

**Note**: Admin functionality is minimal for MVP. Focus is on end-user features.

---

## Non-Functional Requirements

### NFR1: Performance
- **Resume upload & processing**: < 10 seconds for 5MB PDF
- **Basic analysis generation**: < 15 seconds
- **Semantic matching**: < 5 seconds
- **Interview question generation**: < 8 seconds (for 10 questions)
- **Mock interview answer evaluation**: < 6 seconds per answer
- **Dashboard load time**: < 3 seconds

### NFR2: Scalability
- Support at least 100 concurrent users (initial target)
- Database should handle 10,000+ resumes
- Embeddings storage: 100,000+ vector records

### NFR3: Security
- All data encrypted in transit (HTTPS)
- Resume files encrypted at rest
- JWT tokens with expiration (15min access, 7d refresh)
- API rate limiting (100 requests/min per user)
- Input validation on all endpoints
- SQL injection prevention (parameterized queries)
- XSS protection (input sanitization)
- CORS properly configured
- Secrets managed via environment variables (never committed)

### NFR4: Availability
- **Free Hosting**: Best-effort availability (accept cold starts)
- **AWS Deployment**: 99% uptime during active demo periods
- Graceful error handling (no 500 errors without user-friendly messages)

### NFR5: Usability
- Responsive design (mobile, tablet, desktop)
- Accessible (WCAG 2.1 AA target)
- Clear error messages
- Intuitive navigation
- < 3 clicks to reach any major feature

### NFR6: Maintainability
- Modular architecture (microservices)
- Clear code documentation
- API documentation (OpenAPI/Swagger)
- Comprehensive logging
- Unit test coverage target: 70%+
- Integration tests for critical flows

### NFR7: Cost Control
- Free hosting option must be functional
- AWS costs minimized (EC2 manual start/stop)
- LLM API calls limited by usage tiers
- No expensive managed services without justification
- Caching to reduce redundant AI calls

---

## Success Metrics (Portfolio Context)

### Technical Depth Demonstration
- ✅ Full-stack architecture implemented
- ✅ Microservices pattern demonstrated
- ✅ AI/ML integration (embeddings, RAG)
- ✅ Production-grade security
- ✅ Database design with normalization
- ✅ Docker containerization
- ✅ AWS deployment capability

### Interview Talking Points
- Can explain every architecture decision
- Can walk through database schema design
- Can discuss security implementation
- Can explain RAG pipeline in detail
- Can justify technology choices
- Can describe deployment strategy
- Can discuss trade-offs made

### Live Demo Capability
- Public URL accessible without login
- Guest flow demonstrates core value
- Responsive and professional UI
- No errors during demo
- Fast enough for real-time demo

---

## Out of Scope (for MVP)

### Explicitly NOT Included:
- ❌ Paid subscription tiers
- ❌ Team/organization features
- ❌ Video/audio interview recording
- ❌ Resume builder/editor (only upload & analyze)
- ❌ Job board integration
- ❌ Direct application submission
- ❌ Recruiter portal
- ❌ Mobile native apps (web responsive only)
- ❌ Social features (sharing, comparing with others)
- ❌ AI model training (use pre-trained models only)
- ❌ OCR for scanned resumes (accept text-based PDFs only, or use third-party OCR)
- ❌ Multi-language support (English only)
- ❌ Resume templates/design suggestions
- ❌ Salary estimation
- ❌ Company research features

### Potential Future Enhancements (Post-MVP):
- ⏭ Video mock interviews with facial expression analysis
- ⏭ Integration with LinkedIn profile parsing
- ⏭ Resume version control and A/B testing
- ⏭ Community feature (anonymized question sharing)
- ⏭ Advanced analytics (industry benchmarking)
- ⏭ Mobile apps
- ⏭ Browser extension for JD quick analysis

---

## Assumptions

1. **Resume Format**: Only PDF text-based resumes supported (no Word docs, images, or scanned PDFs for MVP)
2. **Language**: English-only for MVP
3. **Target Roles**: Focus on technical roles (software engineering, data science)
4. **LLM Provider**: Will use OpenAI GPT-4 or Claude API (provider abstraction allows swapping)
5. **Embedding Model**: sentence-transformers/all-MiniLM-L6-v2 or similar
6. **User Base**: Initial target is personal portfolio + small user base (not viral scale)
7. **Hosting Budget**: Free tiers + AWS credits (cost-conscious)
8. **Development Time**: Phased implementation over several weeks
9. **Browser Support**: Modern browsers (Chrome, Firefox, Safari, Edge) - no IE11

---

## Open Questions

### Critical Decisions Needed Before Implementation:

1. **Email Verification**: Required for registration or optional?
   - **Recommendation**: Optional for MVP (reduces friction), required for production

2. **Password Reset Flow**: Full email-based reset or simple admin recovery?
   - **Recommendation**: Email-based reset (production-grade)

3. **Resume Retention Policy**: How long to keep guest resume files?
   - **Recommendation**: Delete immediately after analysis (privacy-first)

4. **LLM Provider Choice**: OpenAI GPT-4-turbo vs. Anthropic Claude?
   - **Recommendation**: Abstract interface, start with OpenAI (better embeddings ecosystem)

5. **Embedding Model**: Local (sentence-transformers) vs. API (OpenAI embeddings)?
   - **Recommendation**: Local model (cost control, no API dependency)

6. **Database Hosting (Free Mode)**: Supabase vs. Neon vs. Render PostgreSQL?
   - **Recommendation**: Supabase (best pgvector support, 500MB free tier)

7. **File Storage (Free Mode)**: Database (bytea) vs. local filesystem vs. Cloudinary?
   - **Recommendation**: Database for free mode, S3 for AWS mode

8. **Frontend Hosting**: Vercel vs. Netlify?
   - **Recommendation**: Vercel (better DX, generous free tier)

9. **Backend Hosting (Free Mode)**: Render vs. Railway vs. Fly.io?
   - **Recommendation**: Render (more stable free tier, better Spring Boot support)

10. **OCR for Scanned PDFs**: Tesseract OCR vs. AWS Textract vs. no OCR?
    - **Recommendation**: No OCR for MVP (add in Phase 2 if needed)

---

## Constraints

### Technical Constraints:
- Must run on free hosting tiers (when AWS stopped)
- Must support manual AWS EC2 start/stop (no auto-scaling)
- Must handle cold starts gracefully (free tier backends sleep after inactivity)
- Must work with limited database storage (Supabase 500MB free tier)
- Must minimize LLM API costs (usage limits, caching)

### Resource Constraints:
- Solo developer (you)
- Limited AWS credits
- No budget for paid services (must use free tiers)
- Time constraint (portfolio project, not multi-year development)

### Architectural Constraints:
- Frontend must be decoupled from backend (separate deployments)
- Backend must support environment-based configuration (AWS vs. free)
- Must avoid vendor lock-in where possible (abstraction layers)
- Security must be production-grade (no shortcuts for "student project")

---

## Appendix: User Stories

### Epic 1: Guest Experience
- **US1.1**: As a guest, I want to upload my resume without creating an account, so I can quickly see if the tool is useful
- **US1.2**: As a guest, I want to see my resume score and strengths, so I understand my current resume quality
- **US1.3**: As a guest, I want to see what features are available to registered users, so I'm motivated to create an account

### Epic 2: User Registration & Authentication
- **US2.1**: As a user, I want to create an account with email/password, so I can access advanced features
- **US2.2**: As a user, I want to log in securely, so my data is protected
- **US2.3**: As a user, I want to reset my password if forgotten, so I don't lose access

### Epic 3: Resume Management
- **US3.1**: As a user, I want to upload my resume, so the system can analyze it
- **US3.2**: As a user, I want to see all extracted information, so I can verify accuracy
- **US3.3**: As a user, I want to correct extraction errors, so my analysis is based on accurate data

### Epic 4: Job Matching
- **US4.1**: As a user, I want to paste a job description, so I can see how well I match
- **US4.2**: As a user, I want to see my match score, so I know my chances
- **US4.3**: As a user, I want to see which skills I'm missing, so I know what to learn

### Epic 5: Interview Preparation
- **US5.1**: As a user, I want personalized interview questions, so I can practice relevant scenarios
- **US5.2**: As a user, I want to take a mock interview, so I can practice answering questions
- **US5.3**: As a user, I want feedback on my answers, so I can improve

### Epic 6: Dashboard & Analytics
- **US6.1**: As a user, I want to see my overall readiness, so I know if I'm ready to apply
- **US6.2**: As a user, I want to track my progress over time, so I see improvement
- **US6.3**: As a user, I want to see my interview performance history, so I can identify patterns

---

## Document Change Log

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-10-04 | System Architect | Initial comprehensive product specification |

---

**Next Steps**: 
1. Review and approve this specification
2. Proceed to detailed architecture design (ARCHITECTURE.md)
3. Design database schema (DATABASE_DESIGN.md)
4. Define API contracts (API_SPEC.md)
