-- ============================================================
-- ORBITA MANAGER - Complete Database Schema
-- ============================================================
-- Multi-tenant SaaS AI-native platform
-- PostgreSQL via Supabase

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "vector"; -- For embeddings (pgvector)

-- ============================================================
-- ENUMS
-- ============================================================

CREATE TYPE user_role AS ENUM ('owner', 'admin', 'member', 'viewer', 'guest');
CREATE TYPE project_status AS ENUM ('active', 'paused', 'completed', 'archived', 'cancelled');
CREATE TYPE task_status AS ENUM ('backlog', 'todo', 'in_progress', 'in_review', 'done', 'cancelled');
CREATE TYPE task_priority AS ENUM ('critical', 'high', 'medium', 'low', 'none');
CREATE TYPE sprint_status AS ENUM ('planning', 'active', 'review', 'completed', 'cancelled');
CREATE TYPE meeting_status AS ENUM ('scheduled', 'in_progress', 'completed', 'cancelled');
CREATE TYPE meeting_type AS ENUM ('daily', 'planning', 'review', 'retrospective', 'general', 'one_on_one');
CREATE TYPE ai_provider AS ENUM ('groq', 'gemini', 'deepseek', 'openrouter', 'ollama', 'mistral', 'together', 'openai', 'claude');
CREATE TYPE ai_task_type AS ENUM ('scrum', 'meeting', 'mail', 'notification', 'analytics', 'chat', 'code', 'summary', 'risk');
CREATE TYPE notification_type AS ENUM ('task_assigned', 'task_updated', 'sprint_started', 'sprint_ended', 'meeting_scheduled', 'meeting_summary', 'blocker_detected', 'deadline_warning', 'ai_insight', 'mention', 'system');
CREATE TYPE report_type AS ENUM ('sprint_report', 'weekly_report', 'retrospective', 'executive_summary', 'velocity_report', 'burndown', 'team_analytics');

-- ============================================================
-- WORKSPACES (Multi-tenant root entity)
-- ============================================================

CREATE TABLE workspaces (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) UNIQUE NOT NULL,
  description TEXT,
  logo_url TEXT,
  website_url TEXT,
  industry VARCHAR(100),
  size_range VARCHAR(50), -- '1-10', '11-50', '51-200', '201-500', '500+'
  plan VARCHAR(50) DEFAULT 'free' CHECK (plan IN ('free', 'starter', 'pro', 'enterprise')),
  seats_limit INTEGER DEFAULT 5,
  ai_tokens_used BIGINT DEFAULT 0,
  ai_tokens_limit BIGINT DEFAULT 1000000,
  settings JSONB DEFAULT '{
    "ai_enabled": true,
    "auto_daily": true,
    "auto_weekly_report": true,
    "working_days": [1,2,3,4,5],
    "working_hours_start": "09:00",
    "working_hours_end": "18:00",
    "timezone": "UTC",
    "language": "es",
    "sprint_duration_days": 14
  }'::jsonb,
  google_workspace_domain VARCHAR(255),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- USERS (Extended Supabase auth.users)
-- ============================================================

CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR(255) UNIQUE NOT NULL,
  full_name VARCHAR(255),
  avatar_url TEXT,
  phone VARCHAR(50),
  bio TEXT,
  job_title VARCHAR(255),
  department VARCHAR(255),
  skills TEXT[] DEFAULT '{}',
  timezone VARCHAR(100) DEFAULT 'UTC',
  language VARCHAR(10) DEFAULT 'es',
  google_id VARCHAR(255),
  google_access_token TEXT,
  google_refresh_token TEXT,
  google_token_expiry TIMESTAMPTZ,
  notification_preferences JSONB DEFAULT '{
    "email": true,
    "push": true,
    "slack": false,
    "desktop": true,
    "sound": true
  }'::jsonb,
  ai_preferences JSONB DEFAULT '{
    "preferred_language": "es",
    "verbosity": "balanced",
    "auto_suggestions": true
  }'::jsonb,
  last_active_at TIMESTAMPTZ DEFAULT NOW(),
  is_online BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- WORKSPACE MEMBERS
-- ============================================================

CREATE TABLE workspace_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role user_role DEFAULT 'member',
  permissions JSONB DEFAULT '{}'::jsonb,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  invited_by UUID REFERENCES profiles(id),
  is_active BOOLEAN DEFAULT true,
  UNIQUE (workspace_id, user_id)
);

-- ============================================================
-- PROJECTS
-- ============================================================

CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  key VARCHAR(10) NOT NULL, -- e.g. "ORB", "DEV" - for task IDs
  description TEXT,
  icon VARCHAR(10) DEFAULT '📁',
  color VARCHAR(7) DEFAULT '#6366f1',
  status project_status DEFAULT 'active',
  owner_id UUID REFERENCES profiles(id),
  start_date DATE,
  target_date DATE,
  actual_end_date DATE,
  methodology VARCHAR(50) DEFAULT 'scrum' CHECK (methodology IN ('scrum', 'kanban', 'waterfall', 'hybrid')),
  story_points_scheme VARCHAR(20) DEFAULT 'fibonacci' CHECK (story_points_scheme IN ('fibonacci', 'linear', 'tshirt', 'custom')),
  settings JSONB DEFAULT '{
    "auto_assign": false,
    "require_story_points": true,
    "sprint_goal_required": false,
    "code_review_required": false
  }'::jsonb,
  ai_context TEXT, -- Project-specific AI context
  github_repo_url TEXT,
  figma_url TEXT,
  notion_url TEXT,
  is_archived BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (workspace_id, key)
);

-- ============================================================
-- PROJECT MEMBERS
-- ============================================================

CREATE TABLE project_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role user_role DEFAULT 'member',
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (project_id, user_id)
);

-- ============================================================
-- SPRINTS
-- ============================================================

CREATE TABLE sprints (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  goal TEXT,
  status sprint_status DEFAULT 'planning',
  sprint_number INTEGER NOT NULL,
  start_date DATE,
  end_date DATE,
  velocity_planned INTEGER DEFAULT 0, -- Story points planned
  velocity_completed INTEGER DEFAULT 0, -- Story points completed
  ai_risk_score DECIMAL(3,2) DEFAULT 0.0 CHECK (ai_risk_score BETWEEN 0 AND 1), -- 0=low risk, 1=critical
  ai_risk_factors TEXT[],
  ai_recommendations TEXT,
  retrospective_id UUID, -- Link to retrospective meeting
  completed_at TIMESTAMPTZ,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (project_id, sprint_number)
);

-- ============================================================
-- LABELS (for tasks)
-- ============================================================

CREATE TABLE labels (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name VARCHAR(50) NOT NULL,
  color VARCHAR(7) DEFAULT '#6366f1',
  description TEXT,
  UNIQUE (project_id, name)
);

-- ============================================================
-- TASKS (Core entity)
-- ============================================================

CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  sprint_id UUID REFERENCES sprints(id) ON DELETE SET NULL,
  parent_task_id UUID REFERENCES tasks(id) ON DELETE SET NULL, -- For subtasks
  task_number SERIAL, -- Auto-increment per project (ORB-1, ORB-2...)
  title VARCHAR(500) NOT NULL,
  description TEXT,
  status task_status DEFAULT 'backlog',
  priority task_priority DEFAULT 'medium',
  story_points INTEGER,
  assignee_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  reporter_id UUID REFERENCES profiles(id),
  label_ids UUID[] DEFAULT '{}',
  due_date TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  estimated_hours DECIMAL(6,2),
  actual_hours DECIMAL(6,2),
  blocked_by UUID[], -- Task IDs that block this task
  tags TEXT[] DEFAULT '{}',
  attachments JSONB DEFAULT '[]'::jsonb, -- [{url, name, type, size}]
  ai_generated BOOLEAN DEFAULT false, -- Was this task created by AI?
  ai_summary TEXT, -- AI-generated summary/context
  source VARCHAR(50) DEFAULT 'manual' CHECK (source IN ('manual', 'ai', 'meeting', 'import', 'github')),
  meeting_id UUID, -- If created from meeting
  acceptance_criteria TEXT,
  is_archived BOOLEAN DEFAULT false,
  position INTEGER DEFAULT 0, -- For ordering in kanban
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TASK COMMENTS
-- ============================================================

CREATE TABLE task_comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  is_ai_generated BOOLEAN DEFAULT false,
  ai_provider ai_provider,
  reactions JSONB DEFAULT '{}'::jsonb, -- {"👍": ["user_id1", "user_id2"]}
  edited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TASK ACTIVITY LOG
-- ============================================================

CREATE TABLE task_activities (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  action VARCHAR(100) NOT NULL, -- 'status_changed', 'assigned', 'commented', etc.
  field_name VARCHAR(100),
  old_value TEXT,
  new_value TEXT,
  is_ai_action BOOLEAN DEFAULT false,
  ai_provider ai_provider,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- MEETINGS
-- ============================================================

CREATE TABLE meetings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  sprint_id UUID REFERENCES sprints(id) ON DELETE SET NULL,
  title VARCHAR(500) NOT NULL,
  description TEXT,
  type meeting_type DEFAULT 'general',
  status meeting_status DEFAULT 'scheduled',
  organizer_id UUID NOT NULL REFERENCES profiles(id),
  attendee_ids UUID[] DEFAULT '{}',
  scheduled_start TIMESTAMPTZ NOT NULL,
  scheduled_end TIMESTAMPTZ NOT NULL,
  actual_start TIMESTAMPTZ,
  actual_end TIMESTAMPTZ,
  duration_minutes INTEGER,
  google_meet_url TEXT,
  google_meet_id TEXT,
  google_calendar_event_id TEXT,
  google_calendar_link TEXT,
  recording_url TEXT,
  transcript_raw TEXT,
  transcript_processed JSONB, -- Structured transcript with speaker diarization
  ai_summary TEXT, -- Meeting summary by AI
  ai_action_items JSONB DEFAULT '[]'::jsonb, -- [{title, assignee, due_date, priority}]
  ai_decisions JSONB DEFAULT '[]'::jsonb, -- [{decision, context, made_by}]
  ai_blockers JSONB DEFAULT '[]'::jsonb, -- [{description, assignee, severity}]
  ai_key_points TEXT[] DEFAULT '{}',
  ai_sentiment DECIMAL(3,2), -- -1 to 1
  ai_productivity_score DECIMAL(3,2), -- 0 to 1
  processing_status VARCHAR(50) DEFAULT 'pending' CHECK (processing_status IN ('pending', 'processing', 'completed', 'failed')),
  is_recurring BOOLEAN DEFAULT false,
  recurrence_rule TEXT, -- RRULE format
  parent_meeting_id UUID REFERENCES meetings(id),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- MEETING TRANSCRIPTS
-- ============================================================

CREATE TABLE meeting_transcripts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  meeting_id UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  speaker_name VARCHAR(255),
  speaker_id UUID REFERENCES profiles(id),
  content TEXT NOT NULL,
  start_time_ms INTEGER, -- Milliseconds from start of meeting
  end_time_ms INTEGER,
  confidence DECIMAL(4,3), -- Transcription confidence
  language VARCHAR(10) DEFAULT 'es',
  is_ai_processed BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- AI ACTIONS LOG
-- ============================================================

CREATE TABLE ai_actions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  task_type ai_task_type NOT NULL,
  prompt TEXT NOT NULL,
  response TEXT,
  provider_used ai_provider NOT NULL,
  model_used VARCHAR(100) NOT NULL,
  providers_tried ai_provider[], -- All providers tried before success
  input_tokens INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  total_tokens INTEGER DEFAULT 0,
  cost_usd DECIMAL(10,6) DEFAULT 0.0,
  latency_ms INTEGER,
  success BOOLEAN DEFAULT true,
  error_message TEXT,
  context_id UUID, -- Related entity (task, meeting, sprint)
  context_type VARCHAR(50), -- 'task', 'meeting', 'sprint', 'chat'
  mcp_server VARCHAR(50), -- Which MCP server handled this
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- NOTIFICATIONS
-- ============================================================

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type notification_type NOT NULL,
  title VARCHAR(255) NOT NULL,
  body TEXT,
  action_url TEXT,
  is_read BOOLEAN DEFAULT false,
  is_ai_generated BOOLEAN DEFAULT false,
  related_entity_id UUID, -- Task, meeting, sprint ID
  related_entity_type VARCHAR(50),
  metadata JSONB DEFAULT '{}'::jsonb,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- REPORTS
-- ============================================================

CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  sprint_id UUID REFERENCES sprints(id) ON DELETE SET NULL,
  type report_type NOT NULL,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL, -- Full report content (markdown)
  summary TEXT,
  ai_insights JSONB DEFAULT '[]'::jsonb,
  metrics JSONB DEFAULT '{}'::jsonb, -- Report-specific metrics
  generated_by ai_provider,
  generated_for UUID REFERENCES profiles(id), -- Who requested it
  is_scheduled BOOLEAN DEFAULT false,
  schedule_cron TEXT, -- Cron expression if scheduled
  sent_to UUID[], -- User IDs report was sent to
  period_start DATE,
  period_end DATE,
  is_public BOOLEAN DEFAULT false,
  public_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- AI MEMORY / CONTEXT (Per workspace, summarized)
-- ============================================================

CREATE TABLE ai_memory (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE, -- NULL = workspace-level
  context_key VARCHAR(255) NOT NULL, -- 'workspace_summary', 'user_preferences', etc.
  content TEXT NOT NULL, -- Summarized context
  raw_content TEXT, -- Original content before summarization
  source VARCHAR(100), -- Where this memory came from
  relevance_score DECIMAL(4,3) DEFAULT 1.0,
  is_active BOOLEAN DEFAULT true,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (workspace_id, user_id, context_key)
);

-- ============================================================
-- EMBEDDINGS (for RAG / semantic search)
-- ============================================================

CREATE TABLE embeddings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  entity_id UUID NOT NULL, -- Task, meeting, report, etc.
  entity_type VARCHAR(50) NOT NULL, -- 'task', 'meeting', 'comment', 'report'
  content TEXT NOT NULL, -- Original text
  embedding vector(768), -- Using nomic-embed-text dimensions
  model_used VARCHAR(100) DEFAULT 'nomic-embed-text',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- CHAT CHANNELS (AI Chat)
-- ============================================================

CREATE TABLE chat_channels (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50) DEFAULT 'general' CHECK (type IN ('general', 'project', 'ai', 'direct')),
  description TEXT,
  member_ids UUID[] DEFAULT '{}',
  is_ai_channel BOOLEAN DEFAULT false,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- CHAT MESSAGES
-- ============================================================

CREATE TABLE chat_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  channel_id UUID NOT NULL REFERENCES chat_channels(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  is_ai_response BOOLEAN DEFAULT false,
  ai_provider ai_provider,
  ai_model VARCHAR(100),
  mentions UUID[] DEFAULT '{}', -- Mentioned user IDs
  is_ai_mention BOOLEAN DEFAULT false, -- Was @IA mentioned?
  ai_command VARCHAR(255), -- Extracted AI command
  ai_action_taken VARCHAR(255), -- What AI action was executed
  thread_id UUID REFERENCES chat_messages(id), -- For threading
  reactions JSONB DEFAULT '{}'::jsonb,
  attachments JSONB DEFAULT '[]'::jsonb,
  edited_at TIMESTAMPTZ,
  is_deleted BOOLEAN DEFAULT false,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- ANALYTICS SNAPSHOTS
-- ============================================================

CREATE TABLE analytics_snapshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  sprint_id UUID REFERENCES sprints(id) ON DELETE SET NULL,
  snapshot_date DATE NOT NULL DEFAULT CURRENT_DATE,
  metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Metrics structure:
  -- {
  --   "velocity": 42,
  --   "burndown": {"ideal": 80, "actual": 65},
  --   "task_completion_rate": 0.78,
  --   "team_utilization": 0.85,
  --   "blockers_count": 2,
  --   "cycle_time_avg": 3.2,
  --   "lead_time_avg": 5.1,
  --   "ai_risk_score": 0.35,
  --   "burnout_risk": {"high": [], "medium": ["user_id"], "low": []}
  -- }
  ai_insights TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (workspace_id, project_id, sprint_id, snapshot_date)
);

-- ============================================================
-- AUTOMATION RULES
-- ============================================================

CREATE TABLE automation_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  trigger_event VARCHAR(100) NOT NULL, -- 'task_status_changed', 'sprint_started', etc.
  trigger_conditions JSONB DEFAULT '{}'::jsonb,
  actions JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{type, config}]
  is_active BOOLEAN DEFAULT true,
  is_ai_rule BOOLEAN DEFAULT false, -- AI-generated automation
  run_count INTEGER DEFAULT 0,
  last_run_at TIMESTAMPTZ,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- AUDIT LOG
-- ============================================================

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  action VARCHAR(255) NOT NULL,
  entity_type VARCHAR(100),
  entity_id UUID,
  old_data JSONB,
  new_data JSONB,
  ip_address INET,
  user_agent TEXT,
  is_ai_action BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- INDEXES
-- ============================================================

-- Workspaces
CREATE INDEX idx_workspaces_slug ON workspaces(slug);

-- Profiles
CREATE INDEX idx_profiles_email ON profiles(email);
CREATE INDEX idx_profiles_google_id ON profiles(google_id);

-- Workspace members
CREATE INDEX idx_workspace_members_workspace ON workspace_members(workspace_id);
CREATE INDEX idx_workspace_members_user ON workspace_members(user_id);

-- Projects
CREATE INDEX idx_projects_workspace ON projects(workspace_id);
CREATE INDEX idx_projects_status ON projects(status);

-- Sprints
CREATE INDEX idx_sprints_project ON sprints(project_id);
CREATE INDEX idx_sprints_status ON sprints(status);
CREATE INDEX idx_sprints_dates ON sprints(start_date, end_date);

-- Tasks
CREATE INDEX idx_tasks_workspace ON tasks(workspace_id);
CREATE INDEX idx_tasks_project ON tasks(project_id);
CREATE INDEX idx_tasks_sprint ON tasks(sprint_id);
CREATE INDEX idx_tasks_assignee ON tasks(assignee_id);
CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_tasks_priority ON tasks(priority);
CREATE INDEX idx_tasks_due_date ON tasks(due_date);
CREATE INDEX idx_tasks_created_at ON tasks(created_at DESC);
CREATE INDEX idx_tasks_search ON tasks USING gin(to_tsvector('spanish', title || ' ' || COALESCE(description, '')));

-- Meetings
CREATE INDEX idx_meetings_workspace ON meetings(workspace_id);
CREATE INDEX idx_meetings_project ON meetings(project_id);
CREATE INDEX idx_meetings_scheduled ON meetings(scheduled_start);
CREATE INDEX idx_meetings_status ON meetings(status);
CREATE INDEX idx_meetings_organizer ON meetings(organizer_id);

-- Notifications
CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_unread ON notifications(user_id, is_read) WHERE is_read = false;
CREATE INDEX idx_notifications_created ON notifications(created_at DESC);

-- AI Actions
CREATE INDEX idx_ai_actions_workspace ON ai_actions(workspace_id);
CREATE INDEX idx_ai_actions_created ON ai_actions(created_at DESC);
CREATE INDEX idx_ai_actions_provider ON ai_actions(provider_used);

-- Chat Messages
CREATE INDEX idx_chat_messages_channel ON chat_messages(channel_id);
CREATE INDEX idx_chat_messages_workspace ON chat_messages(workspace_id);
CREATE INDEX idx_chat_messages_created ON chat_messages(created_at DESC);
CREATE INDEX idx_chat_messages_ai ON chat_messages(is_ai_mention) WHERE is_ai_mention = true;

-- Embeddings
CREATE INDEX idx_embeddings_workspace ON embeddings(workspace_id);
CREATE INDEX idx_embeddings_entity ON embeddings(entity_id, entity_type);
CREATE INDEX idx_embeddings_vector ON embeddings USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- Analytics
CREATE INDEX idx_analytics_workspace_date ON analytics_snapshots(workspace_id, snapshot_date DESC);

-- Audit
CREATE INDEX idx_audit_workspace ON audit_logs(workspace_id);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_created ON audit_logs(created_at DESC);

-- ============================================================
-- FUNCTIONS
-- ============================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at triggers
CREATE TRIGGER update_workspaces_updated_at BEFORE UPDATE ON workspaces FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON projects FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_sprints_updated_at BEFORE UPDATE ON sprints FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_tasks_updated_at BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_meetings_updated_at BEFORE UPDATE ON meetings FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER update_ai_memory_updated_at BEFORE UPDATE ON ai_memory FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Auto-create profile on user signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Log task activity on status change
CREATE OR REPLACE FUNCTION log_task_activity()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status != NEW.status THEN
    INSERT INTO task_activities (task_id, user_id, action, field_name, old_value, new_value)
    VALUES (NEW.id, NEW.assignee_id, 'status_changed', 'status', OLD.status::text, NEW.status::text);
  END IF;
  IF OLD.assignee_id IS DISTINCT FROM NEW.assignee_id THEN
    INSERT INTO task_activities (task_id, user_id, action, field_name, old_value, new_value)
    VALUES (NEW.id, NEW.assignee_id, 'assignee_changed', 'assignee_id', OLD.assignee_id::text, NEW.assignee_id::text);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_task_changes AFTER UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION log_task_activity();

-- Calculate sprint velocity on task completion
CREATE OR REPLACE FUNCTION update_sprint_velocity()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'done' AND OLD.status != 'done' AND NEW.sprint_id IS NOT NULL THEN
    UPDATE sprints
    SET velocity_completed = (
      SELECT COALESCE(SUM(story_points), 0)
      FROM tasks
      WHERE sprint_id = NEW.sprint_id AND status = 'done' AND story_points IS NOT NULL
    )
    WHERE id = NEW.sprint_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_sprint_velocity_trigger AFTER UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION update_sprint_velocity();

-- Semantic search function
CREATE OR REPLACE FUNCTION search_embeddings(
  query_embedding vector(768),
  workspace_uuid UUID,
  entity_types TEXT[],
  match_threshold FLOAT DEFAULT 0.7,
  match_count INT DEFAULT 10
)
RETURNS TABLE (
  entity_id UUID,
  entity_type TEXT,
  content TEXT,
  similarity FLOAT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    e.entity_id,
    e.entity_type,
    e.content,
    1 - (e.embedding <=> query_embedding) AS similarity
  FROM embeddings e
  WHERE e.workspace_id = workspace_uuid
    AND (entity_types IS NULL OR e.entity_type = ANY(entity_types))
    AND 1 - (e.embedding <=> query_embedding) > match_threshold
  ORDER BY e.embedding <=> query_embedding
  LIMIT match_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================

ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE sprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE meeting_transcripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE analytics_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE automation_rules ENABLE ROW LEVEL SECURITY;

-- Helper function to check workspace membership
CREATE OR REPLACE FUNCTION is_workspace_member(workspace_uuid UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM workspace_members
    WHERE workspace_id = workspace_uuid AND user_id = auth.uid() AND is_active = true
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION get_user_workspace_role(workspace_uuid UUID)
RETURNS user_role AS $$
DECLARE
  member_role user_role;
BEGIN
  SELECT role INTO member_role
  FROM workspace_members
  WHERE workspace_id = workspace_uuid AND user_id = auth.uid() AND is_active = true;
  RETURN member_role;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Profiles policies
CREATE POLICY "Users can view their own profile" ON profiles FOR SELECT USING (id = auth.uid());
CREATE POLICY "Users can update their own profile" ON profiles FOR UPDATE USING (id = auth.uid());
CREATE POLICY "Workspace members can view member profiles" ON profiles FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM workspace_members wm1
    JOIN workspace_members wm2 ON wm1.workspace_id = wm2.workspace_id
    WHERE wm1.user_id = auth.uid() AND wm2.user_id = profiles.id AND wm1.is_active = true
  ));

-- Workspaces policies
CREATE POLICY "Members can view workspace" ON workspaces FOR SELECT USING (is_workspace_member(id));
CREATE POLICY "Owners can update workspace" ON workspaces FOR UPDATE
  USING (get_user_workspace_role(id) IN ('owner', 'admin'));

-- Workspace members policies
CREATE POLICY "Members can view workspace members" ON workspace_members FOR SELECT
  USING (is_workspace_member(workspace_id));
CREATE POLICY "Admins can manage workspace members" ON workspace_members FOR ALL
  USING (get_user_workspace_role(workspace_id) IN ('owner', 'admin'));

-- Projects policies
CREATE POLICY "Workspace members can view projects" ON projects FOR SELECT USING (is_workspace_member(workspace_id));
CREATE POLICY "Members can create projects" ON projects FOR INSERT WITH CHECK (is_workspace_member(workspace_id));
CREATE POLICY "Admins and project owners can update projects" ON projects FOR UPDATE
  USING (is_workspace_member(workspace_id) AND (owner_id = auth.uid() OR get_user_workspace_role(workspace_id) IN ('owner', 'admin')));

-- Sprints policies
CREATE POLICY "Workspace members can view sprints" ON sprints FOR SELECT USING (is_workspace_member(workspace_id));
CREATE POLICY "Members can manage sprints" ON sprints FOR ALL USING (is_workspace_member(workspace_id));

-- Tasks policies
CREATE POLICY "Workspace members can view tasks" ON tasks FOR SELECT USING (is_workspace_member(workspace_id));
CREATE POLICY "Workspace members can create tasks" ON tasks FOR INSERT WITH CHECK (is_workspace_member(workspace_id));
CREATE POLICY "Workspace members can update tasks" ON tasks FOR UPDATE USING (is_workspace_member(workspace_id));
CREATE POLICY "Admins can delete tasks" ON tasks FOR DELETE USING (get_user_workspace_role(workspace_id) IN ('owner', 'admin'));

-- Task comments policies
CREATE POLICY "Members can view comments" ON task_comments FOR SELECT
  USING (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_id AND is_workspace_member(t.workspace_id)));
CREATE POLICY "Members can add comments" ON task_comments FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM tasks t WHERE t.id = task_id AND is_workspace_member(t.workspace_id)));

-- Meetings policies
CREATE POLICY "Workspace members can view meetings" ON meetings FOR SELECT USING (is_workspace_member(workspace_id));
CREATE POLICY "Workspace members can create meetings" ON meetings FOR INSERT WITH CHECK (is_workspace_member(workspace_id));
CREATE POLICY "Organizers and admins can update meetings" ON meetings FOR UPDATE
  USING (is_workspace_member(workspace_id) AND (organizer_id = auth.uid() OR get_user_workspace_role(workspace_id) IN ('owner', 'admin')));

-- Notifications policies
CREATE POLICY "Users can view their own notifications" ON notifications FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Users can update their notifications" ON notifications FOR UPDATE USING (user_id = auth.uid());

-- AI Actions policies
CREATE POLICY "Members can view AI actions" ON ai_actions FOR SELECT USING (is_workspace_member(workspace_id));
CREATE POLICY "Members can create AI actions" ON ai_actions FOR INSERT WITH CHECK (is_workspace_member(workspace_id));

-- Reports policies
CREATE POLICY "Members can view reports" ON reports FOR SELECT USING (is_workspace_member(workspace_id));
CREATE POLICY "Members can create reports" ON reports FOR INSERT WITH CHECK (is_workspace_member(workspace_id));

-- Chat policies
CREATE POLICY "Members can view channels" ON chat_channels FOR SELECT USING (is_workspace_member(workspace_id));
CREATE POLICY "Members can create channels" ON chat_channels FOR INSERT WITH CHECK (is_workspace_member(workspace_id));
CREATE POLICY "Members can view messages" ON chat_messages FOR SELECT USING (is_workspace_member(workspace_id));
CREATE POLICY "Members can create messages" ON chat_messages FOR INSERT WITH CHECK (is_workspace_member(workspace_id));
CREATE POLICY "Authors can update their messages" ON chat_messages FOR UPDATE USING (user_id = auth.uid());

-- Embeddings policies
CREATE POLICY "Members can view embeddings" ON embeddings FOR SELECT USING (is_workspace_member(workspace_id));
CREATE POLICY "Members can insert embeddings" ON embeddings FOR INSERT WITH CHECK (is_workspace_member(workspace_id));

-- Analytics policies
CREATE POLICY "Members can view analytics" ON analytics_snapshots FOR SELECT USING (is_workspace_member(workspace_id));

-- ============================================================
-- REALTIME PUBLICATIONS (Supabase Realtime)
-- ============================================================

ALTER PUBLICATION supabase_realtime ADD TABLE tasks;
ALTER PUBLICATION supabase_realtime ADD TABLE task_comments;
ALTER PUBLICATION supabase_realtime ADD TABLE sprints;
ALTER PUBLICATION supabase_realtime ADD TABLE meetings;
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE chat_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE ai_actions;
ALTER PUBLICATION supabase_realtime ADD TABLE analytics_snapshots;
