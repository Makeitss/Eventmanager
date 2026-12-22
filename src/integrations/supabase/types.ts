export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      access_requests: {
        Row: {
          business: string
          created_at: string
          email: string
          full_name: string
          id: string
          reviewed: boolean
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          business: string
          created_at?: string
          email: string
          full_name: string
          id?: string
          reviewed?: boolean
          whatsapp: string
        }
        Update: {
          business?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          reviewed?: boolean
          whatsapp?: string
        }
        Relationships: []
      }
      ad_reviews: {
        Row: {
          created_at: string
          created_by: string | null
          duration: number
          filename: string
          form: NonNullable<Json>
          id: string
          is_partial: boolean
          media_type: string
          org_id: string
          periods: NonNullable<Json>
          report: NonNullable<Json>
          score: number
          summary: NonNullable<Json>
          thumb: string | null
          whatsapp_ad: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          duration?: number
          filename: string
          form: NonNullable<Json>
          id?: string
          is_partial?: boolean
          media_type: string
          org_id: string
          periods?: NonNullable<Json>
          report: NonNullable<Json>
          score: number
          summary: NonNullable<Json>
          thumb?: string | null
          whatsapp_ad?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          duration?: number
          filename?: string
          form?: NonNullable<Json>
          id?: string
          is_partial?: boolean
          media_type?: string
          org_id?: string
          periods?: NonNullable<Json>
          report?: NonNullable<Json>
          score?: number
          summary?: NonNullable<Json>
          thumb?: string | null
          whatsapp_ad?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ad_reviews_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_reviews_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_classifications: {
        Row: {
          at_last_t: string | null
          conversation_id: string | null
          created_at: string | null
          id: string
          model: string | null
          result: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          at_last_t?: string | null
          conversation_id?: string | null
          created_at?: string | null
          id?: string
          model?: string | null
          result: NonNullable<Json>
        }
        Update: {
          at_last_t?: string | null
          conversation_id?: string | null
          created_at?: string | null
          id?: string
          model?: string | null
          result?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "ai_classifications_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_drafts: {
        Row: {
          advisor_id: string | null
          alternatives: Json | null
          block_reason: string | null
          body: string
          confidence: number | null
          conversation_id: string
          countdown_seconds: number
          created_at: string
          edit_distance: number | null
          editing_by: string | null
          editing_heartbeat_at: string | null
          final_body: string | null
          guidance: Json | null
          id: string
          intent: string | null
          latency_ms: number | null
          line_id: string
          model: string | null
          needs_human: boolean | null
          org_id: string
          paused_remaining_sec: number | null
          prompt_version_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          scheduled_send_at: string
          status: Database["public"]["Enums"]["draft_status"]
          tokens_in: number | null
          tokens_out: number | null
          trigger_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          advisor_id?: string | null
          alternatives?: Json | null
          block_reason?: string | null
          body: string
          confidence?: number | null
          conversation_id: string
          countdown_seconds?: number
          created_at?: string
          edit_distance?: number | null
          editing_by?: string | null
          editing_heartbeat_at?: string | null
          final_body?: string | null
          guidance?: Json | null
          id?: string
          intent?: string | null
          latency_ms?: number | null
          line_id: string
          model?: string | null
          needs_human?: boolean | null
          org_id: string
          paused_remaining_sec?: number | null
          prompt_version_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          scheduled_send_at: string
          status?: Database["public"]["Enums"]["draft_status"]
          tokens_in?: number | null
          tokens_out?: number | null
          trigger_message_id?: string | null
        }
        Update: {
          advisor_id?: string | null
          alternatives?: Json | null
          block_reason?: string | null
          body?: string
          confidence?: number | null
          conversation_id?: string
          countdown_seconds?: number
          created_at?: string
          edit_distance?: number | null
          editing_by?: string | null
          editing_heartbeat_at?: string | null
          final_body?: string | null
          guidance?: Json | null
          id?: string
          intent?: string | null
          latency_ms?: number | null
          line_id?: string
          model?: string | null
          needs_human?: boolean | null
          org_id?: string
          paused_remaining_sec?: number | null
          prompt_version_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          scheduled_send_at?: string
          status?: Database["public"]["Enums"]["draft_status"]
          tokens_in?: number | null
          tokens_out?: number | null
          trigger_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_drafts_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_drafts_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_drafts_editing_by_fkey"
            columns: ["editing_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_drafts_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_drafts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_drafts_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_drafts_trigger_message_id_fkey"
            columns: ["trigger_message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_examples: {
        Row: {
          created_at: string | null
          customer_message: string
          id: string
          ideal_reply: string
          notes: string | null
          org_id: string
          profile_id: string | null
          source_conversation_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          customer_message: string
          id?: string
          ideal_reply: string
          notes?: string | null
          org_id: string
          profile_id?: string | null
          source_conversation_id?: string | null
        }
        Update: {
          created_at?: string | null
          customer_message?: string
          id?: string
          ideal_reply?: string
          notes?: string | null
          org_id?: string
          profile_id?: string | null
          source_conversation_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_examples_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_examples_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "ai_training_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_examples_source_conversation_id_fkey"
            columns: ["source_conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_feedback: {
        Row: {
          created_at: string | null
          draft_id: string | null
          final: string | null
          id: string
          original: string | null
          outcome: string
          profile_id: string | null
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          draft_id?: string | null
          final?: string | null
          id?: string
          original?: string | null
          outcome: string
          profile_id?: string | null
          reason?: string | null
        }
        Update: {
          created_at?: string | null
          draft_id?: string | null
          final?: string | null
          id?: string
          original?: string | null
          outcome?: string
          profile_id?: string | null
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_feedback_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "ai_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_feedback_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "ai_training_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_knowledge_items: {
        Row: {
          content: string
          enabled: boolean | null
          file_url: string | null
          id: string
          kind: string
          org_id: string
          profile_id: string | null
          title: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          content: string
          enabled?: boolean | null
          file_url?: string | null
          id?: string
          kind: string
          org_id: string
          profile_id?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Update: {
          content?: string
          enabled?: boolean | null
          file_url?: string | null
          id?: string
          kind?: string
          org_id?: string
          profile_id?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_knowledge_items_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_knowledge_items_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "ai_training_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_prompt_versions: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string
          profile_id: string
          snapshot: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          profile_id: string
          snapshot: NonNullable<Json>
          version: number
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string
          profile_id?: string
          snapshot?: NonNullable<Json>
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "ai_prompt_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_prompt_versions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "ai_training_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_review_queue: {
        Row: {
          conversation_id: string
          created_at: string | null
          priority: number | null
          requested_by: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string | null
          priority?: number | null
          requested_by?: string | null
        }
        Update: {
          conversation_id?: string
          created_at?: string | null
          priority?: number | null
          requested_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_review_queue_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: true
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_review_queue_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_training_profiles: {
        Row: {
          advisor_id: string | null
          api_key_secret_ref: string | null
          auto_send_business_hours_only: boolean | null
          auto_send_enabled: boolean | null
          base_url: string | null
          business_info: string | null
          countdown_seconds: number
          created_at: string | null
          enabled: boolean | null
          escalation_rules: string | null
          id: string
          language: string | null
          line_id: string | null
          max_auto_per_hour: number | null
          min_confidence: number | null
          model: string | null
          name: string
          org_id: string
          provider: string | null
          rules_do: string | null
          rules_dont: string | null
          signature: string | null
          system_prompt: string
          tone: string | null
          typing_delay: boolean | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          advisor_id?: string | null
          api_key_secret_ref?: string | null
          auto_send_business_hours_only?: boolean | null
          auto_send_enabled?: boolean | null
          base_url?: string | null
          business_info?: string | null
          countdown_seconds?: number
          created_at?: string | null
          enabled?: boolean | null
          escalation_rules?: string | null
          id?: string
          language?: string | null
          line_id?: string | null
          max_auto_per_hour?: number | null
          min_confidence?: number | null
          model?: string | null
          name: string
          org_id: string
          provider?: string | null
          rules_do?: string | null
          rules_dont?: string | null
          signature?: string | null
          system_prompt?: string
          tone?: string | null
          typing_delay?: boolean | null
          updated_at?: string | null
        }
        Update: {
          advisor_id?: string | null
          api_key_secret_ref?: string | null
          auto_send_business_hours_only?: boolean | null
          auto_send_enabled?: boolean | null
          base_url?: string | null
          business_info?: string | null
          countdown_seconds?: number
          created_at?: string | null
          enabled?: boolean | null
          escalation_rules?: string | null
          id?: string
          language?: string | null
          line_id?: string | null
          max_auto_per_hour?: number | null
          min_confidence?: number | null
          model?: string | null
          name?: string
          org_id?: string
          provider?: string | null
          rules_do?: string | null
          rules_dont?: string | null
          signature?: string | null
          system_prompt?: string
          tone?: string | null
          typing_delay?: boolean | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_training_profiles_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_training_profiles_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_training_profiles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      alert_events: {
        Row: {
          advisor_id: string | null
          body: string | null
          conversation_id: string | null
          created_at: string | null
          id: string
          kind: Database["public"]["Enums"]["alert_kind"]
          last_notified_at: string | null
          line_id: string | null
          org_id: string
          reason: string | null
          resolved_at: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          advisor_id?: string | null
          body?: string | null
          conversation_id?: string | null
          created_at?: string | null
          id?: string
          kind: Database["public"]["Enums"]["alert_kind"]
          last_notified_at?: string | null
          line_id?: string | null
          org_id: string
          reason?: string | null
          resolved_at?: string | null
          title?: string | null
        }
        Update: {
          advisor_id?: string | null
          body?: string | null
          conversation_id?: string | null
          created_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["alert_kind"]
          last_notified_at?: string | null
          line_id?: string | null
          org_id?: string
          reason?: string | null
          resolved_at?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "alert_events_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_events_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_events_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          at: string | null
          entity: string | null
          entity_id: string | null
          id: number
          ip: unknown
          meta: Json | null
          org_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          at?: string | null
          entity?: string | null
          entity_id?: string | null
          id?: number
          ip?: unknown
          meta?: Json | null
          org_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          at?: string | null
          entity?: string | null
          entity_id?: string | null
          id?: number
          ip?: unknown
          meta?: Json | null
          org_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      contacts: {
        Row: {
          cities: string[] | null
          consent_at: string | null
          consent_source: string | null
          consent_status: string | null
          created_at: string | null
          custom_fields: Json | null
          deleted_at: string | null
          detected_name: string | null
          display_name: string | null
          do_not_contact: boolean | null
          email: string | null
          id: string
          is_business: boolean | null
          org_id: string
          phone: string | null
          push_name: string | null
          saved_name: string | null
          tags: string[] | null
          title: string | null
          updated_at: string | null
          wa_ids: string[]
          wholesale: boolean | null
        }
        ComputedFields: never
        Insert: {
          cities?: string[] | null
          consent_at?: string | null
          consent_source?: string | null
          consent_status?: string | null
          created_at?: string | null
          custom_fields?: Json | null
          deleted_at?: string | null
          detected_name?: string | null
          display_name?: never
          do_not_contact?: boolean | null
          email?: string | null
          id?: string
          is_business?: boolean | null
          org_id: string
          phone?: string | null
          push_name?: string | null
          saved_name?: string | null
          tags?: string[] | null
          title?: string | null
          updated_at?: string | null
          wa_ids?: string[]
          wholesale?: boolean | null
        }
        Update: {
          cities?: string[] | null
          consent_at?: string | null
          consent_source?: string | null
          consent_status?: string | null
          created_at?: string | null
          custom_fields?: Json | null
          deleted_at?: string | null
          detected_name?: string | null
          display_name?: never
          do_not_contact?: boolean | null
          email?: string | null
          id?: string
          is_business?: boolean | null
          org_id?: string
          phone?: string | null
          push_name?: string | null
          saved_name?: string | null
          tags?: string[] | null
          title?: string | null
          updated_at?: string | null
          wa_ids?: string[]
          wholesale?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "contacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          ai_mode: Database["public"]["Enums"]["ai_mode"]
          ai_paused_until: string | null
          ai_summary: Json | null
          ai_summary_t: string | null
          archived: boolean | null
          assigned_to: string | null
          auto_summary: string | null
          chat_id: string
          cities: string[] | null
          closed_reason: string | null
          cold: boolean | null
          contact_id: string
          first_seen: string | null
          first_t: string | null
          follow_up_priority: string | null
          handoff_to: string | null
          hidden_at: string | null
          id: string
          is_new: boolean | null
          last_from_me: boolean | null
          last_message_preview: string | null
          last_t: string | null
          line_id: string
          main_topic: string | null
          metrics: Json | null
          models: string[] | null
          opportunity_level: string | null
          opportunity_score: number | null
          org_id: string
          payments: string[] | null
          pinned: boolean | null
          prices: number[] | null
          products: string[] | null
          stage: string
          stage_evidence: string | null
          stage_source: string
          temperature: string | null
          unread_count: number | null
          updated_at: string | null
          wa_labels: string[] | null
          waiting: boolean | null
          waiting_raw_sec: number | null
          waiting_sec: number | null
          waiting_since: string | null
          wholesale: boolean | null
        }
        ComputedFields: never
        Insert: {
          ai_mode?: Database["public"]["Enums"]["ai_mode"]
          ai_paused_until?: string | null
          ai_summary?: Json | null
          ai_summary_t?: string | null
          archived?: boolean | null
          assigned_to?: string | null
          auto_summary?: string | null
          chat_id: string
          cities?: string[] | null
          closed_reason?: string | null
          cold?: boolean | null
          contact_id: string
          first_seen?: string | null
          first_t?: string | null
          follow_up_priority?: string | null
          handoff_to?: string | null
          hidden_at?: string | null
          id?: string
          is_new?: boolean | null
          last_from_me?: boolean | null
          last_message_preview?: string | null
          last_t?: string | null
          line_id: string
          main_topic?: string | null
          metrics?: Json | null
          models?: string[] | null
          opportunity_level?: string | null
          opportunity_score?: number | null
          org_id: string
          payments?: string[] | null
          pinned?: boolean | null
          prices?: number[] | null
          products?: string[] | null
          stage?: string
          stage_evidence?: string | null
          stage_source?: string
          temperature?: string | null
          unread_count?: number | null
          updated_at?: string | null
          wa_labels?: string[] | null
          waiting?: boolean | null
          waiting_raw_sec?: number | null
          waiting_sec?: number | null
          waiting_since?: string | null
          wholesale?: boolean | null
        }
        Update: {
          ai_mode?: Database["public"]["Enums"]["ai_mode"]
          ai_paused_until?: string | null
          ai_summary?: Json | null
          ai_summary_t?: string | null
          archived?: boolean | null
          assigned_to?: string | null
          auto_summary?: string | null
          chat_id?: string
          cities?: string[] | null
          closed_reason?: string | null
          cold?: boolean | null
          contact_id?: string
          first_seen?: string | null
          first_t?: string | null
          follow_up_priority?: string | null
          handoff_to?: string | null
          hidden_at?: string | null
          id?: string
          is_new?: boolean | null
          last_from_me?: boolean | null
          last_message_preview?: string | null
          last_t?: string | null
          line_id?: string
          main_topic?: string | null
          metrics?: Json | null
          models?: string[] | null
          opportunity_level?: string | null
          opportunity_score?: number | null
          org_id?: string
          payments?: string[] | null
          pinned?: boolean | null
          prices?: number[] | null
          products?: string[] | null
          stage?: string
          stage_evidence?: string | null
          stage_source?: string
          temperature?: string | null
          unread_count?: number | null
          updated_at?: string | null
          wa_labels?: string[] | null
          waiting?: boolean | null
          waiting_raw_sec?: number | null
          waiting_sec?: number | null
          waiting_since?: string | null
          wholesale?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_handoff_to_fkey"
            columns: ["handoff_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      data_requests: {
        Row: {
          closed_at: string | null
          contact_id: string | null
          created_at: string | null
          id: string
          kind: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          contact_id?: string | null
          created_at?: string | null
          id?: string
          kind?: string | null
          status?: string | null
        }
        Update: {
          closed_at?: string | null
          contact_id?: string | null
          created_at?: string | null
          id?: string
          kind?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "data_requests_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      directory_entries: {
        Row: {
          archived: boolean | null
          chat_id: string
          first_seen: string | null
          is_business_contact: boolean | null
          labels: string[] | null
          last_t: string | null
          line_id: string
          phone: string | null
          push_name: string | null
          saved_name: string | null
          title: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          archived?: boolean | null
          chat_id: string
          first_seen?: string | null
          is_business_contact?: boolean | null
          labels?: string[] | null
          last_t?: string | null
          line_id: string
          phone?: string | null
          push_name?: string | null
          saved_name?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Update: {
          archived?: boolean | null
          chat_id?: string
          first_seen?: string | null
          is_business_contact?: boolean | null
          labels?: string[] | null
          last_t?: string | null
          line_id?: string
          phone?: string | null
          push_name?: string | null
          saved_name?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "directory_entries_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      export_jobs: {
        Row: {
          created_at: string | null
          file_url: string | null
          id: string
          kind: string
          org_id: string | null
          params: Json | null
          requested_by: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          file_url?: string | null
          id?: string
          kind: string
          org_id?: string | null
          params?: Json | null
          requested_by?: string | null
          status?: string | null
        }
        Update: {
          created_at?: string | null
          file_url?: string | null
          id?: string
          kind?: string
          org_id?: string | null
          params?: Json | null
          requested_by?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "export_jobs_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      line_members: {
        Row: {
          line_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          line_id: string
          user_id: string
        }
        Update: {
          line_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "line_members_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "line_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          ack: number | null
          body: string | null
          client_msg_id: string | null
          conversation_id: string
          created_at: string | null
          draft_id: string | null
          duration: number | null
          extra: Json | null
          forwarded: boolean | null
          from_me: boolean
          id: string
          is_auto: boolean | null
          line_id: string
          media_mime: string | null
          media_url: string | null
          org_id: string
          sender_user_id: string | null
          source: Database["public"]["Enums"]["msg_source"]
          t: string
          type: string
          wa_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          ack?: number | null
          body?: string | null
          client_msg_id?: string | null
          conversation_id: string
          created_at?: string | null
          draft_id?: string | null
          duration?: number | null
          extra?: Json | null
          forwarded?: boolean | null
          from_me: boolean
          id?: string
          is_auto?: boolean | null
          line_id: string
          media_mime?: string | null
          media_url?: string | null
          org_id: string
          sender_user_id?: string | null
          source?: Database["public"]["Enums"]["msg_source"]
          t: string
          type: string
          wa_message_id?: string | null
        }
        Update: {
          ack?: number | null
          body?: string | null
          client_msg_id?: string | null
          conversation_id?: string
          created_at?: string | null
          draft_id?: string | null
          duration?: number | null
          extra?: Json | null
          forwarded?: boolean | null
          from_me?: boolean
          id?: string
          is_auto?: boolean | null
          line_id?: string
          media_mime?: string | null
          media_url?: string | null
          org_id?: string
          sender_user_id?: string | null
          source?: Database["public"]["Enums"]["msg_source"]
          t?: string
          type?: string
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_user_id_fkey"
            columns: ["sender_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          author_id: string | null
          body: string
          contact_id: string | null
          conversation_id: string | null
          created_at: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string | null
          id?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          contact_id?: string | null
          conversation_id?: string | null
          created_at?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      org_settings: {
        Row: {
          ai: NonNullable<Json>
          alerts: NonNullable<Json>
          auto_reply_patterns: string[]
          business_hours: NonNullable<Json>
          business_name: string | null
          cold_after_hours: number
          followup_patterns: string[]
          global_auto_send_enabled: boolean
          global_send_kill_switch: boolean
          manager_name: string | null
          no_reply_hours: number
          org_id: string
          retention_days: number | null
          send_read_receipts: boolean
          sla_minutes: number
        }
        ComputedFields: never
        Insert: {
          ai?: NonNullable<Json>
          alerts?: NonNullable<Json>
          auto_reply_patterns?: string[]
          business_hours?: NonNullable<Json>
          business_name?: string | null
          cold_after_hours?: number
          followup_patterns?: string[]
          global_auto_send_enabled?: boolean
          global_send_kill_switch?: boolean
          manager_name?: string | null
          no_reply_hours?: number
          org_id: string
          retention_days?: number | null
          send_read_receipts?: boolean
          sla_minutes?: number
        }
        Update: {
          ai?: NonNullable<Json>
          alerts?: NonNullable<Json>
          auto_reply_patterns?: string[]
          business_hours?: NonNullable<Json>
          business_name?: string | null
          cold_after_hours?: number
          followup_patterns?: string[]
          global_auto_send_enabled?: boolean
          global_send_kill_switch?: boolean
          manager_name?: string | null
          no_reply_hours?: number
          org_id?: string
          retention_days?: number | null
          send_read_receipts?: boolean
          sla_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "org_settings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string | null
          id: string
          name: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          name?: string
          timezone?: string
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          timezone?: string
        }
        Relationships: []
      }
      outbound_queue: {
        Row: {
          attempts: number | null
          body: string
          client_msg_id: string
          conversation_id: string
          created_at: string | null
          draft_id: string | null
          id: string
          last_error: string | null
          line_id: string
          org_id: string
          requested_by: string | null
          send_after: string | null
          sent_at: string | null
          source: Database["public"]["Enums"]["msg_source"]
          status: Database["public"]["Enums"]["outbound_status"]
        }
        ComputedFields: never
        Insert: {
          attempts?: number | null
          body: string
          client_msg_id: string
          conversation_id: string
          created_at?: string | null
          draft_id?: string | null
          id?: string
          last_error?: string | null
          line_id: string
          org_id: string
          requested_by?: string | null
          send_after?: string | null
          sent_at?: string | null
          source: Database["public"]["Enums"]["msg_source"]
          status?: Database["public"]["Enums"]["outbound_status"]
        }
        Update: {
          attempts?: number | null
          body?: string
          client_msg_id?: string
          conversation_id?: string
          created_at?: string | null
          draft_id?: string | null
          id?: string
          last_error?: string | null
          line_id?: string
          org_id?: string
          requested_by?: string | null
          send_after?: string | null
          sent_at?: string | null
          source?: Database["public"]["Enums"]["msg_source"]
          status?: Database["public"]["Enums"]["outbound_status"]
        }
        Relationships: [
          {
            foreignKeyName: "outbound_queue_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outbound_queue_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outbound_queue_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outbound_queue_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          color: string | null
          id: string
          is_lost: boolean | null
          is_won: boolean | null
          name: string
          org_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          id?: string
          is_lost?: boolean | null
          is_won?: boolean | null
          name: string
          org_id: string
          position: number
        }
        Update: {
          color?: string | null
          id?: string
          is_lost?: boolean | null
          is_won?: boolean | null
          name?: string
          org_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_stages_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active: boolean
          avatar_url: string | null
          created_at: string | null
          full_name: string
          id: string
          notif_prefs: NonNullable<Json>
          org_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          avatar_url?: string | null
          created_at?: string | null
          full_name: string
          id: string
          notif_prefs?: NonNullable<Json>
          org_id: string
        }
        Update: {
          active?: boolean
          avatar_url?: string | null
          created_at?: string | null
          full_name?: string
          id?: string
          notif_prefs?: NonNullable<Json>
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      quick_replies: {
        Row: {
          body: string
          id: string
          org_id: string
          owner_id: string | null
          shared: boolean | null
          shortcut: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          id?: string
          org_id: string
          owner_id?: string | null
          shared?: boolean | null
          shortcut?: string | null
          title?: string | null
        }
        Update: {
          body?: string
          id?: string
          org_id?: string
          owner_id?: string | null
          shared?: boolean | null
          shortcut?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quick_replies_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quick_replies_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      resync_windows: {
        Row: {
          created_at: string | null
          from_t: string
          line_id: string
          reason: string | null
          until_t: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          from_t: string
          line_id: string
          reason?: string | null
          until_t: string
        }
        Update: {
          created_at?: string | null
          from_t?: string
          line_id?: string
          reason?: string | null
          until_t?: string
        }
        Relationships: [
          {
            foreignKeyName: "resync_windows_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: true
            referencedRelation: "whatsapp_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      rule_catalogs: {
        Row: {
          enabled: boolean | null
          id: string
          kind: string
          name: string | null
          org_id: string
          pattern: string
          position: number | null
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean | null
          id?: string
          kind: string
          name?: string | null
          org_id: string
          pattern: string
          position?: number | null
        }
        Update: {
          enabled?: boolean | null
          id?: string
          kind?: string
          name?: string | null
          org_id?: string
          pattern?: string
          position?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rule_catalogs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      stage_history: {
        Row: {
          at: string | null
          by_user: string | null
          conversation_id: string | null
          evidence: string | null
          from_stage: string | null
          id: number
          source: string | null
          to_stage: string | null
        }
        ComputedFields: never
        Insert: {
          at?: string | null
          by_user?: string | null
          conversation_id?: string | null
          evidence?: string | null
          from_stage?: string | null
          id?: number
          source?: string | null
          to_stage?: string | null
        }
        Update: {
          at?: string | null
          by_user?: string | null
          conversation_id?: string | null
          evidence?: string | null
          from_stage?: string | null
          id?: number
          source?: string | null
          to_stage?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stage_history_by_user_fkey"
            columns: ["by_user"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stage_history_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      sync_log: {
        Row: {
          at: string
          chats_changed: number | null
          id: number
          line_id: string | null
          took_ms: number | null
          total_chats: number | null
          unread_chats: number | null
        }
        ComputedFields: never
        Insert: {
          at?: string
          chats_changed?: number | null
          id?: number
          line_id?: string | null
          took_ms?: number | null
          total_chats?: number | null
          unread_chats?: number | null
        }
        Update: {
          at?: string
          chats_changed?: number | null
          id?: number
          line_id?: string | null
          took_ms?: number | null
          total_chats?: number | null
          unread_chats?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sync_log_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_to: string | null
          contact_id: string | null
          contacted: string | null
          contacted_at: string | null
          conversation_id: string | null
          created_at: string | null
          done: boolean | null
          due_at: string | null
          id: string
          org_id: string
          result_notes: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          contact_id?: string | null
          contacted?: string | null
          contacted_at?: string | null
          conversation_id?: string | null
          created_at?: string | null
          done?: boolean | null
          due_at?: string | null
          id?: string
          org_id: string
          result_notes?: string | null
          title: string
        }
        Update: {
          assigned_to?: string | null
          contact_id?: string | null
          contacted?: string | null
          contacted_at?: string | null
          conversation_id?: string | null
          created_at?: string | null
          done?: boolean | null
          due_at?: string | null
          id?: string
          org_id?: string
          result_notes?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_lines: {
        Row: {
          advisor_id: string | null
          bridge_session_id: string | null
          created_at: string | null
          deleted_at: string | null
          display_name: string | null
          ext_version: string | null
          heartbeat: Json | null
          id: string
          last_heartbeat_at: string | null
          last_qr: string | null
          last_sync_at: string | null
          mode: Database["public"]["Enums"]["line_mode"]
          org_id: string
          phone: string
          send_enabled: boolean
          send_rate_per_hour: number
          status: Database["public"]["Enums"]["line_status"]
          wa_version: string | null
        }
        ComputedFields: never
        Insert: {
          advisor_id?: string | null
          bridge_session_id?: string | null
          created_at?: string | null
          deleted_at?: string | null
          display_name?: string | null
          ext_version?: string | null
          heartbeat?: Json | null
          id?: string
          last_heartbeat_at?: string | null
          last_qr?: string | null
          last_sync_at?: string | null
          mode?: Database["public"]["Enums"]["line_mode"]
          org_id: string
          phone: string
          send_enabled?: boolean
          send_rate_per_hour?: number
          status?: Database["public"]["Enums"]["line_status"]
          wa_version?: string | null
        }
        Update: {
          advisor_id?: string | null
          bridge_session_id?: string | null
          created_at?: string | null
          deleted_at?: string | null
          display_name?: string | null
          ext_version?: string | null
          heartbeat?: Json | null
          id?: string
          last_heartbeat_at?: string | null
          last_qr?: string | null
          last_sync_at?: string | null
          mode?: Database["public"]["Enums"]["line_mode"]
          org_id?: string
          phone?: string
          send_enabled?: boolean
          send_rate_per_hour?: number
          status?: Database["public"]["Enums"]["line_status"]
          wa_version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_lines_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_see_conversation: { Args: { target: string }; Returns: boolean }
      can_see_line: {
        Args: { target_line: string; uid: string }
        Returns: boolean
      }
      current_org: { Args: Record<PropertyKey, never>; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      initialize_crm_profile: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      is_manager: { Args: Record<PropertyKey, never>; Returns: boolean }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
    }
    Enums: {
      ai_mode: "off" | "copilot" | "auto"
      alert_kind:
        | "waiting"
        | "stale_line"
        | "missed_call"
        | "draft_expiring"
        | "draft_auto_sent"
        | "ai_needs_human"
        | "line_banned"
      app_role: "admin" | "supervisor" | "advisor"
      draft_status:
        | "pending"
        | "editing"
        | "sent"
        | "sent_edited"
        | "auto_sent"
        | "discarded"
        | "stale"
        | "blocked"
        | "failed"
      line_mode: "bridge" | "cloud_api" | "monitor_extension"
      line_status:
        | "pending_qr"
        | "connecting"
        | "online"
        | "offline"
        | "logged_out"
        | "banned"
        | "error"
      msg_source:
        | "wa_sync"
        | "wa_realtime"
        | "crm_manual"
        | "ai_draft_sent"
        | "ai_auto_sent"
        | "import_monitor"
      outbound_status:
        | "queued"
        | "sending"
        | "sent"
        | "delivered"
        | "read"
        | "failed"
        | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      ai_mode: ["off", "copilot", "auto"],
      alert_kind: [
        "waiting",
        "stale_line",
        "missed_call",
        "draft_expiring",
        "draft_auto_sent",
        "ai_needs_human",
        "line_banned",
      ],
      app_role: ["admin", "supervisor", "advisor"],
      draft_status: [
        "pending",
        "editing",
        "sent",
        "sent_edited",
        "auto_sent",
        "discarded",
        "stale",
        "blocked",
        "failed",
      ],
      line_mode: ["bridge", "cloud_api", "monitor_extension"],
      line_status: [
        "pending_qr",
        "connecting",
        "online",
        "offline",
        "logged_out",
        "banned",
        "error",
      ],
      msg_source: [
        "wa_sync",
        "wa_realtime",
        "crm_manual",
        "ai_draft_sent",
        "ai_auto_sent",
        "import_monitor",
      ],
      outbound_status: [
        "queued",
        "sending",
        "sent",
        "delivered",
        "read",
        "failed",
        "cancelled",
      ],
    },
  },
} as const
