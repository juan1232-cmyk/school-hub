// Generated from the Supabase schema (supabase/migrations). Regenerate with the
// Supabase CLI or MCP `generate_typescript_types` after changing the schema.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      grades: {
        Row: {
          created_at: string
          external_id: string | null
          graded_at: string | null
          id: string
          max_score: number
          score: number
          source: string
          subject_id: string
          title: string
          updated_at: string
          user_id: string
          weight: number
        }
        Insert: {
          created_at?: string
          external_id?: string | null
          graded_at?: string | null
          id?: string
          max_score?: number
          score: number
          source?: string
          subject_id: string
          title: string
          updated_at?: string
          user_id?: string
          weight?: number
        }
        Update: {
          created_at?: string
          external_id?: string | null
          graded_at?: string | null
          id?: string
          max_score?: number
          score?: number
          source?: string
          subject_id?: string
          title?: string
          updated_at?: string
          user_id?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "grades_subject_fk"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      items: {
        Row: {
          all_day: boolean
          created_at: string
          description: string | null
          end_at: string | null
          external_id: string | null
          id: string
          parent_item_id: string | null
          source: string
          start_at: string | null
          status: string
          subject_id: string | null
          title: string
          type: string
          updated_at: string
          url: string | null
          user_edited: boolean
          user_id: string
        }
        Insert: {
          all_day?: boolean
          created_at?: string
          description?: string | null
          end_at?: string | null
          external_id?: string | null
          id?: string
          parent_item_id?: string | null
          source?: string
          start_at?: string | null
          status?: string
          subject_id?: string | null
          title: string
          type: string
          updated_at?: string
          url?: string | null
          user_edited?: boolean
          user_id?: string
        }
        Update: {
          all_day?: boolean
          created_at?: string
          description?: string | null
          end_at?: string | null
          external_id?: string | null
          id?: string
          parent_item_id?: string | null
          source?: string
          start_at?: string | null
          status?: string
          subject_id?: string | null
          title?: string
          type?: string
          updated_at?: string
          url?: string | null
          user_edited?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "items_parent_fk"
            columns: ["parent_item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "items_subject_fk"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      mistakes: {
        Row: {
          created_at: string
          due_on: string
          id: string
          photo: string | null
          reason: string
          streak: number
          subject_id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          due_on: string
          id?: string
          photo?: string | null
          reason: string
          streak?: number
          subject_id: string
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          due_on?: string
          id?: string
          photo?: string | null
          reason?: string
          streak?: number
          subject_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mistakes_subject_fk"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      mock_exams: {
        Row: {
          correct: number
          exam_id: string | null
          id: string
          problems: number
          subject_id: string
          taken_at: string
          user_id: string
        }
        Insert: {
          correct: number
          exam_id?: string | null
          id?: string
          problems: number
          subject_id: string
          taken_at?: string
          user_id?: string
        }
        Update: {
          correct?: number
          exam_id?: string | null
          id?: string
          problems?: number
          subject_id?: string
          taken_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mock_exams_exam_fk"
            columns: ["exam_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "mock_exams_subject_fk"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      moodle_connection: {
        Row: {
          base_url: string
          created_at: string
          last_error: string | null
          last_sync_at: string | null
          moodle_user_id: number | null
          needs_reconnect: boolean
          site_name: string | null
          sync_started_at: string | null
          token_encrypted: string
          updated_at: string
          user_id: string
        }
        Insert: {
          base_url: string
          created_at?: string
          last_error?: string | null
          last_sync_at?: string | null
          moodle_user_id?: number | null
          needs_reconnect?: boolean
          site_name?: string | null
          sync_started_at?: string | null
          token_encrypted: string
          updated_at?: string
          user_id: string
        }
        Update: {
          base_url?: string
          created_at?: string
          last_error?: string | null
          last_sync_at?: string | null
          moodle_user_id?: number | null
          needs_reconnect?: boolean
          site_name?: string | null
          sync_started_at?: string | null
          token_encrypted?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          created_at: string
          study_prefs: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          study_prefs?: Json
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          study_prefs?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subjects: {
        Row: {
          color: string
          created_at: string
          id: string
          moodle_course_id: number | null
          moodle_name: string | null
          moodle_url: string | null
          name: string
          short_name: string | null
          teacher: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          color?: string
          created_at?: string
          id?: string
          moodle_course_id?: number | null
          moodle_name?: string | null
          moodle_url?: string | null
          name: string
          short_name?: string | null
          teacher?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          moodle_course_id?: number | null
          moodle_name?: string | null
          moodle_url?: string | null
          name?: string
          short_name?: string | null
          teacher?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database["public"]

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"]
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
