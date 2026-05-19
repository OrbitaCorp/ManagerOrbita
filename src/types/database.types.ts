// ============================================================
// SUPABASE DATABASE TYPES
// Auto-generate with: npm run db:generate
// ============================================================

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      workspaces: {
        Row: {
          id: string;
          name: string;
          slug: string;
          description: string | null;
          logo_url: string | null;
          plan: string;
          seats_limit: number;
          ai_tokens_used: number;
          ai_tokens_limit: number;
          settings: Json;
          google_workspace_domain: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['workspaces']['Row'], 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Database['public']['Tables']['workspaces']['Insert']>;
      };

      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string | null;
          avatar_url: string | null;
          job_title: string | null;
          department: string | null;
          timezone: string;
          language: string;
          google_id: string | null;
          notification_preferences: Json;
          ai_preferences: Json;
          last_active_at: string;
          is_online: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['profiles']['Row']> & { id: string; email: string };
        Update: Partial<Database['public']['Tables']['profiles']['Row']>;
      };

      workspace_members: {
        Row: {
          id: string;
          workspace_id: string;
          user_id: string;
          role: 'owner' | 'admin' | 'member' | 'viewer' | 'guest';
          permissions: Json;
          joined_at: string;
          invited_by: string | null;
          is_active: boolean;
        };
        Insert: Omit<Database['public']['Tables']['workspace_members']['Row'], 'id' | 'joined_at'> & { id?: string };
        Update: Partial<Database['public']['Tables']['workspace_members']['Insert']>;
      };

      projects: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          key: string;
          description: string | null;
          icon: string;
          color: string;
          status: 'active' | 'paused' | 'completed' | 'archived' | 'cancelled';
          owner_id: string | null;
          start_date: string | null;
          target_date: string | null;
          methodology: string;
          story_points_scheme: string;
          settings: Json;
          ai_context: string | null;
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['projects']['Row'], 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Database['public']['Tables']['projects']['Insert']>;
      };

      sprints: {
        Row: {
          id: string;
          project_id: string;
          workspace_id: string;
          name: string;
          goal: string | null;
          status: 'planning' | 'active' | 'review' | 'completed' | 'cancelled';
          sprint_number: number;
          start_date: string | null;
          end_date: string | null;
          velocity_planned: number;
          velocity_completed: number;
          ai_risk_score: number | null;
          ai_risk_factors: string[] | null;
          ai_recommendations: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['sprints']['Row'], 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Database['public']['Tables']['sprints']['Insert']>;
      };

      tasks: {
        Row: {
          id: string;
          workspace_id: string;
          project_id: string;
          sprint_id: string | null;
          parent_task_id: string | null;
          task_number: number;
          title: string;
          description: string | null;
          status: 'backlog' | 'todo' | 'in_progress' | 'in_review' | 'done' | 'cancelled';
          priority: 'critical' | 'high' | 'medium' | 'low' | 'none';
          story_points: number | null;
          assignee_id: string | null;
          reporter_id: string | null;
          due_date: string | null;
          started_at: string | null;
          completed_at: string | null;
          estimated_hours: number | null;
          actual_hours: number | null;
          blocked_by: string[] | null;
          tags: string[];
          ai_generated: boolean;
          ai_summary: string | null;
          source: string;
          meeting_id: string | null;
          acceptance_criteria: string | null;
          position: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['tasks']['Row'], 'id' | 'task_number' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Database['public']['Tables']['tasks']['Insert']>;
      };

      meetings: {
        Row: {
          id: string;
          workspace_id: string;
          project_id: string | null;
          sprint_id: string | null;
          title: string;
          description: string | null;
          type: 'daily' | 'planning' | 'review' | 'retrospective' | 'general' | 'one_on_one';
          status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
          organizer_id: string;
          attendee_ids: string[];
          scheduled_start: string;
          scheduled_end: string;
          actual_start: string | null;
          actual_end: string | null;
          google_meet_url: string | null;
          google_meet_id: string | null;
          google_calendar_event_id: string | null;
          transcript_raw: string | null;
          ai_summary: string | null;
          ai_action_items: Json;
          ai_decisions: Json;
          ai_blockers: Json;
          ai_key_points: string[];
          ai_sentiment: number | null;
          ai_productivity_score: number | null;
          processing_status: string;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['meetings']['Row'], 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Database['public']['Tables']['meetings']['Insert']>;
      };

      notifications: {
        Row: {
          id: string;
          workspace_id: string;
          user_id: string;
          type: string;
          title: string;
          body: string | null;
          action_url: string | null;
          is_read: boolean;
          is_ai_generated: boolean;
          related_entity_id: string | null;
          related_entity_type: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['notifications']['Row'], 'id' | 'created_at'> & { id?: string };
        Update: Partial<Database['public']['Tables']['notifications']['Insert']>;
      };

      chat_messages: {
        Row: {
          id: string;
          channel_id: string;
          workspace_id: string;
          user_id: string | null;
          content: string;
          is_ai_response: boolean;
          ai_provider: string | null;
          ai_model: string | null;
          mentions: string[];
          is_ai_mention: boolean;
          ai_command: string | null;
          ai_action_taken: string | null;
          thread_id: string | null;
          reactions: Json;
          attachments: Json;
          is_deleted: boolean;
          metadata: Json;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['chat_messages']['Row'], 'id' | 'created_at'> & { id?: string };
        Update: Partial<Database['public']['Tables']['chat_messages']['Insert']>;
      };

      ai_actions: {
        Row: {
          id: string;
          workspace_id: string;
          user_id: string | null;
          task_type: string;
          prompt: string;
          response: string | null;
          provider_used: string;
          model_used: string;
          providers_tried: string[] | null;
          input_tokens: number;
          output_tokens: number;
          total_tokens: number;
          cost_usd: number;
          latency_ms: number | null;
          success: boolean;
          error_message: string | null;
          context_id: string | null;
          context_type: string | null;
          mcp_server: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['ai_actions']['Row'], 'id' | 'created_at'> & { id?: string };
        Update: Partial<Database['public']['Tables']['ai_actions']['Insert']>;
      };

      reports: {
        Row: {
          id: string;
          workspace_id: string;
          project_id: string | null;
          sprint_id: string | null;
          type: string;
          title: string;
          content: string;
          summary: string | null;
          ai_insights: Json;
          metrics: Json;
          generated_by: string | null;
          period_start: string | null;
          period_end: string | null;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['reports']['Row'], 'id' | 'created_at'> & { id?: string };
        Update: Partial<Database['public']['Tables']['reports']['Insert']>;
      };

      analytics_snapshots: {
        Row: {
          id: string;
          workspace_id: string;
          project_id: string | null;
          sprint_id: string | null;
          snapshot_date: string;
          metrics: Json;
          ai_insights: string | null;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['analytics_snapshots']['Row'], 'id' | 'created_at'> & { id?: string };
        Update: Partial<Database['public']['Tables']['analytics_snapshots']['Insert']>;
      };

      embeddings: {
        Row: {
          id: string;
          workspace_id: string;
          entity_id: string;
          entity_type: string;
          content: string;
          embedding: number[] | null;
          model_used: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['embeddings']['Row'], 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Database['public']['Tables']['embeddings']['Insert']>;
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_workspace_member: { Args: { workspace_uuid: string }; Returns: boolean };
      get_user_workspace_role: { Args: { workspace_uuid: string }; Returns: string };
      search_embeddings: {
        Args: { query_embedding: number[]; workspace_uuid: string; entity_types: string[]; match_threshold?: number; match_count?: number };
        Returns: Array<{ entity_id: string; entity_type: string; content: string; similarity: number }>;
      };
    };
    Enums: {
      user_role: 'owner' | 'admin' | 'member' | 'viewer' | 'guest';
      task_status: 'backlog' | 'todo' | 'in_progress' | 'in_review' | 'done' | 'cancelled';
      task_priority: 'critical' | 'high' | 'medium' | 'low' | 'none';
      sprint_status: 'planning' | 'active' | 'review' | 'completed' | 'cancelled';
      meeting_type: 'daily' | 'planning' | 'review' | 'retrospective' | 'general' | 'one_on_one';
      ai_provider: 'groq' | 'gemini' | 'deepseek' | 'openrouter' | 'ollama' | 'mistral' | 'together' | 'openai' | 'claude';
    };
  };
}
