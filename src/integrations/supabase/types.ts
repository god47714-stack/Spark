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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      bot_projects: {
        Row: {
          bot_mode: string | null
          bot_response_css: string | null
          bot_response_html: string | null
          bot_response_js: string | null
          bot_token: string
          bot_user_id: string
          bot_username: string | null
          created_at: string
          id: string
          updated_at: string
          webhook_active: boolean
        }
        Insert: {
          bot_mode?: string | null
          bot_response_css?: string | null
          bot_response_html?: string | null
          bot_response_js?: string | null
          bot_token: string
          bot_user_id: string
          bot_username?: string | null
          created_at?: string
          id?: string
          updated_at?: string
          webhook_active?: boolean
        }
        Update: {
          bot_mode?: string | null
          bot_response_css?: string | null
          bot_response_html?: string | null
          bot_response_js?: string | null
          bot_token?: string
          bot_user_id?: string
          bot_username?: string | null
          created_at?: string
          id?: string
          updated_at?: string
          webhook_active?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "bot_projects_bot_user_id_fkey"
            columns: ["bot_user_id"]
            isOneToOne: false
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_users: {
        Row: {
          created_at: string
          credits: number
          current_mode: string | null
          daily_ai_uses: number
          id: string
          is_admin: boolean
          last_ai_reset: string
          referral_code: string | null
          subdomain: string | null
          telegram_chat_id: number
          telegram_first_name: string | null
          telegram_username: string | null
          updated_at: string
          website_limit: number
        }
        Insert: {
          created_at?: string
          credits?: number
          current_mode?: string | null
          daily_ai_uses?: number
          id?: string
          is_admin?: boolean
          last_ai_reset?: string
          referral_code?: string | null
          subdomain?: string | null
          telegram_chat_id: number
          telegram_first_name?: string | null
          telegram_username?: string | null
          updated_at?: string
          website_limit?: number
        }
        Update: {
          created_at?: string
          credits?: number
          current_mode?: string | null
          daily_ai_uses?: number
          id?: string
          is_admin?: boolean
          last_ai_reset?: string
          referral_code?: string | null
          subdomain?: string | null
          telegram_chat_id?: number
          telegram_first_name?: string | null
          telegram_username?: string | null
          updated_at?: string
          website_limit?: number
        }
        Relationships: []
      }
      deep_ai_sessions: {
        Row: {
          answers: Json
          bot_user_id: string
          created_at: string
          id: string
          step: string
          updated_at: string
          website_id: string | null
        }
        Insert: {
          answers?: Json
          bot_user_id: string
          created_at?: string
          id?: string
          step?: string
          updated_at?: string
          website_id?: string | null
        }
        Update: {
          answers?: Json
          bot_user_id?: string
          created_at?: string
          id?: string
          step?: string
          updated_at?: string
          website_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deep_ai_sessions_bot_user_id_fkey"
            columns: ["bot_user_id"]
            isOneToOne: false
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deep_ai_sessions_website_id_fkey"
            columns: ["website_id"]
            isOneToOne: false
            referencedRelation: "websites"
            referencedColumns: ["id"]
          },
        ]
      }
      force_join_channels: {
        Row: {
          button_name: string
          channel_id: string
          channel_invite_link: string
          created_at: string
          id: string
          is_active: boolean
        }
        Insert: {
          button_name?: string
          channel_id: string
          channel_invite_link: string
          created_at?: string
          id?: string
          is_active?: boolean
        }
        Update: {
          button_name?: string
          channel_id?: string
          channel_invite_link?: string
          created_at?: string
          id?: string
          is_active?: boolean
        }
        Relationships: []
      }
      referrals: {
        Row: {
          created_at: string
          id: string
          referred_id: string
          referrer_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          referred_id: string
          referrer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          referred_id?: string
          referrer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referred_id_fkey"
            columns: ["referred_id"]
            isOneToOne: true
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
        ]
      }
      websites: {
        Row: {
          bot_user_id: string
          created_at: string
          css_content: string | null
          html_content: string | null
          id: string
          is_published: boolean | null
          js_content: string | null
          subdomain: string
          title: string | null
          updated_at: string
        }
        Insert: {
          bot_user_id: string
          created_at?: string
          css_content?: string | null
          html_content?: string | null
          id?: string
          is_published?: boolean | null
          js_content?: string | null
          subdomain: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          bot_user_id?: string
          created_at?: string
          css_content?: string | null
          html_content?: string | null
          id?: string
          is_published?: boolean | null
          js_content?: string | null
          subdomain?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "websites_bot_user_id_fkey"
            columns: ["bot_user_id"]
            isOneToOne: false
            referencedRelation: "bot_users"
            referencedColumns: ["id"]
          },
        ]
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

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
