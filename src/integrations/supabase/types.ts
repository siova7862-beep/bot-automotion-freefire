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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          accounts_per_credit: number
          auto_refund: boolean
          default_region: string
          friends_per_credit: number
          guilds_per_credit: number
          id: number
          indus_theme: Json
          maintenance_enabled: boolean
          maintenance_message: string
          maintenance_theme: Json
          maintenance_title: string
          max_accounts_per_job: number
          max_friends_per_job: number
          max_guilds_per_job: number
          max_threads: number
          max_visits_per_job: number
          nick_mode: string
          nick_prefix: string
          panel_theme: Json
          release_version: string
          rotate_ip_on_fail: boolean
          updated_at: string
          visits_per_credit: number
          whatsapp: string
        }
        Insert: {
          accounts_per_credit?: number
          auto_refund?: boolean
          default_region?: string
          friends_per_credit?: number
          guilds_per_credit?: number
          id?: number
          indus_theme?: Json
          maintenance_enabled?: boolean
          maintenance_message?: string
          maintenance_theme?: Json
          maintenance_title?: string
          max_accounts_per_job?: number
          max_friends_per_job?: number
          max_guilds_per_job?: number
          max_threads?: number
          max_visits_per_job?: number
          nick_mode?: string
          nick_prefix?: string
          panel_theme?: Json
          release_version?: string
          rotate_ip_on_fail?: boolean
          updated_at?: string
          visits_per_credit?: number
          whatsapp?: string
        }
        Update: {
          accounts_per_credit?: number
          auto_refund?: boolean
          default_region?: string
          friends_per_credit?: number
          guilds_per_credit?: number
          id?: number
          indus_theme?: Json
          maintenance_enabled?: boolean
          maintenance_message?: string
          maintenance_theme?: Json
          maintenance_title?: string
          max_accounts_per_job?: number
          max_friends_per_job?: number
          max_guilds_per_job?: number
          max_threads?: number
          max_visits_per_job?: number
          nick_mode?: string
          nick_prefix?: string
          panel_theme?: Json
          release_version?: string
          rotate_ip_on_fail?: boolean
          updated_at?: string
          visits_per_credit?: number
          whatsapp?: string
        }
        Relationships: []
      }
      app_updates: {
        Row: {
          body: string
          created_at: string
          id: string
          kind: string
          published: boolean
          succeeded: boolean
          title: string
          version: string
        }
        Insert: {
          body?: string
          created_at?: string
          id?: string
          kind?: string
          published?: boolean
          succeeded?: boolean
          title: string
          version?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          kind?: string
          published?: boolean
          succeeded?: boolean
          title?: string
          version?: string
        }
        Relationships: []
      }
      bans: {
        Row: {
          banned_at: string
          banned_by: string | null
          reason: string
          user_id: string
        }
        Insert: {
          banned_at?: string
          banned_by?: string | null
          reason?: string
          user_id: string
        }
        Update: {
          banned_at?: string
          banned_by?: string | null
          reason?: string
          user_id?: string
        }
        Relationships: []
      }
      credits: {
        Row: {
          free_credits: number
          ip_blocked: boolean
          last_reset: string
          paid_credits: number
          signup_ip: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          free_credits?: number
          ip_blocked?: boolean
          last_reset?: string
          paid_credits?: number
          signup_ip?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          free_credits?: number
          ip_blocked?: boolean
          last_reset?: string
          paid_credits?: number
          signup_ip?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      friend_jobs: {
        Row: {
          created_at: string
          credits_spent: number
          current_ip: string | null
          failed: number
          finished_at: string | null
          id: string
          ip_rotations: number
          last_error: string | null
          last_tick_at: string | null
          mode: string
          nick_prefix: string
          player: Json | null
          refunded_credits: number
          refunded_visits: number
          region: string
          requested: number
          sent: number
          started_at: string | null
          status: string
          target_uid: string
          thread_stats: Json
          threads: number
          updated_at: string
          used_ip: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          credits_spent?: number
          current_ip?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          ip_rotations?: number
          last_error?: string | null
          last_tick_at?: string | null
          mode?: string
          nick_prefix?: string
          player?: Json | null
          refunded_credits?: number
          refunded_visits?: number
          region?: string
          requested: number
          sent?: number
          started_at?: string | null
          status?: string
          target_uid: string
          thread_stats?: Json
          threads?: number
          updated_at?: string
          used_ip?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          credits_spent?: number
          current_ip?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          ip_rotations?: number
          last_error?: string | null
          last_tick_at?: string | null
          mode?: string
          nick_prefix?: string
          player?: Json | null
          refunded_credits?: number
          refunded_visits?: number
          region?: string
          requested?: number
          sent?: number
          started_at?: string | null
          status?: string
          target_uid?: string
          thread_stats?: Json
          threads?: number
          updated_at?: string
          used_ip?: string | null
          user_id?: string
        }
        Relationships: []
      }
      guild_jobs: {
        Row: {
          created_at: string
          credits_spent: number
          current_ip: string | null
          failed: number
          finished_at: string | null
          id: string
          ip_rotations: number
          last_error: string | null
          last_tick_at: string | null
          mode: string
          nick_prefix: string
          player: Json | null
          refunded_credits: number
          refunded_visits: number
          region: string
          requested: number
          sent: number
          started_at: string | null
          status: string
          target_uid: string
          thread_stats: Json
          threads: number
          updated_at: string
          used_ip: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          credits_spent?: number
          current_ip?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          ip_rotations?: number
          last_error?: string | null
          last_tick_at?: string | null
          mode?: string
          nick_prefix?: string
          player?: Json | null
          refunded_credits?: number
          refunded_visits?: number
          region?: string
          requested: number
          sent?: number
          started_at?: string | null
          status?: string
          target_uid: string
          thread_stats?: Json
          threads?: number
          updated_at?: string
          used_ip?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          credits_spent?: number
          current_ip?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          ip_rotations?: number
          last_error?: string | null
          last_tick_at?: string | null
          mode?: string
          nick_prefix?: string
          player?: Json | null
          refunded_credits?: number
          refunded_visits?: number
          region?: string
          requested?: number
          sent?: number
          started_at?: string | null
          status?: string
          target_uid?: string
          thread_stats?: Json
          threads?: number
          updated_at?: string
          used_ip?: string | null
          user_id?: string
        }
        Relationships: []
      }
      ip_locks: {
        Row: {
          created_at: string
          ip: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          ip: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          ip?: string
          user_id?: string | null
        }
        Relationships: []
      }
      outbound_ips: {
        Row: {
          active: boolean
          created_at: string
          id: string
          label: string
          proxy_url: string | null
          region: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          label: string
          proxy_url?: string | null
          region?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          label?: string
          proxy_url?: string | null
          region?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          birth_date: string | null
          created_at: string
          email: string | null
          id: string
          username: string | null
        }
        Insert: {
          birth_date?: string | null
          created_at?: string
          email?: string | null
          id: string
          username?: string | null
        }
        Update: {
          birth_date?: string | null
          created_at?: string
          email?: string | null
          id?: string
          username?: string | null
        }
        Relationships: []
      }
      proxy_pool: {
        Row: {
          active: boolean
          blocked: boolean
          checked_at: string | null
          country: string
          created_at: string
          fail_count: number
          host: string
          id: string
          last_fail_at: string | null
          last_ok_at: string | null
          latency_ms: number | null
          ok_count: number
          port: number
          region: string
          scheme: string
          source: string
          url: string
        }
        Insert: {
          active?: boolean
          blocked?: boolean
          checked_at?: string | null
          country?: string
          created_at?: string
          fail_count?: number
          host: string
          id?: string
          last_fail_at?: string | null
          last_ok_at?: string | null
          latency_ms?: number | null
          ok_count?: number
          port: number
          region?: string
          scheme?: string
          source?: string
          url: string
        }
        Update: {
          active?: boolean
          blocked?: boolean
          checked_at?: string | null
          country?: string
          created_at?: string
          fail_count?: number
          host?: string
          id?: string
          last_fail_at?: string | null
          last_ok_at?: string | null
          latency_ms?: number | null
          ok_count?: number
          port?: number
          region?: string
          scheme?: string
          source?: string
          url?: string
        }
        Relationships: []
      }
      rate_buckets: {
        Row: {
          blocked_until: string | null
          bucket: string
          hits: number
          window_start: string
        }
        Insert: {
          blocked_until?: string | null
          bucket: string
          hits?: number
          window_start?: string
        }
        Update: {
          blocked_until?: string | null
          bucket?: string
          hits?: number
          window_start?: string
        }
        Relationships: []
      }
      security_events: {
        Row: {
          created_at: string
          detail: Json
          email: string | null
          id: string
          ip: string | null
          kind: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          detail?: Json
          email?: string | null
          id?: string
          ip?: string | null
          kind: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: Json
          email?: string | null
          id?: string
          ip?: string | null
          kind?: string
          user_id?: string | null
        }
        Relationships: []
      }
      tcp_accounts: {
        Row: {
          chat_server: string
          clan_id: string
          created_at: string
          game_server: string
          id: string
          job_id: string
          last_error: string | null
          last_seen: string | null
          nickname: string
          region: string
          slot: number
          status: string
          tcp_ok: boolean
          uid: string
          updated_at: string
          user_id: string
        }
        Insert: {
          chat_server?: string
          clan_id?: string
          created_at?: string
          game_server?: string
          id?: string
          job_id: string
          last_error?: string | null
          last_seen?: string | null
          nickname?: string
          region?: string
          slot?: number
          status?: string
          tcp_ok?: boolean
          uid?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          chat_server?: string
          clan_id?: string
          created_at?: string
          game_server?: string
          id?: string
          job_id?: string
          last_error?: string | null
          last_seen?: string | null
          nickname?: string
          region?: string
          slot?: number
          status?: string
          tcp_ok?: boolean
          uid?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tcp_accounts_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "tcp_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      tcp_commands: {
        Row: {
          args: string
          command: string
          created_at: string
          fail_count: number
          id: string
          job_id: string
          ok_count: number
          result: string
          status: string
          target_uid: string
          user_id: string
        }
        Insert: {
          args?: string
          command: string
          created_at?: string
          fail_count?: number
          id?: string
          job_id: string
          ok_count?: number
          result?: string
          status?: string
          target_uid?: string
          user_id: string
        }
        Update: {
          args?: string
          command?: string
          created_at?: string
          fail_count?: number
          id?: string
          job_id?: string
          ok_count?: number
          result?: string
          status?: string
          target_uid?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tcp_commands_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "tcp_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      tcp_jobs: {
        Row: {
          created_at: string
          credits_spent: number
          failed: number
          finished_at: string | null
          fixed_uid: string
          id: string
          last_error: string | null
          last_tick_at: string | null
          online: number
          refunded_credits: number
          region: string
          requested: number
          started_at: string | null
          status: string
          threads: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          credits_spent?: number
          failed?: number
          finished_at?: string | null
          fixed_uid?: string
          id?: string
          last_error?: string | null
          last_tick_at?: string | null
          online?: number
          refunded_credits?: number
          region?: string
          requested?: number
          started_at?: string | null
          status?: string
          threads?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          credits_spent?: number
          failed?: number
          finished_at?: string | null
          fixed_uid?: string
          id?: string
          last_error?: string | null
          last_tick_at?: string | null
          online?: number
          refunded_credits?: number
          region?: string
          requested?: number
          started_at?: string | null
          status?: string
          threads?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tcp_secrets: {
        Row: {
          access_token: string
          account_id: string
          created_at: string
          iv_hex: string
          jwt: string
          key_hex: string
          open_id: string
          server_url: string
          ts: number
        }
        Insert: {
          access_token?: string
          account_id: string
          created_at?: string
          iv_hex?: string
          jwt?: string
          key_hex?: string
          open_id?: string
          server_url?: string
          ts?: number
        }
        Update: {
          access_token?: string
          account_id?: string
          created_at?: string
          iv_hex?: string
          jwt?: string
          key_hex?: string
          open_id?: string
          server_url?: string
          ts?: number
        }
        Relationships: [
          {
            foreignKeyName: "tcp_secrets_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "tcp_accounts"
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
      visit_jobs: {
        Row: {
          created_at: string
          credits_spent: number
          current_ip: string | null
          failed: number
          finished_at: string | null
          id: string
          ip_rotations: number
          last_error: string | null
          last_tick_at: string | null
          mode: string
          nick_prefix: string
          player: Json | null
          refunded_credits: number
          refunded_visits: number
          region: string
          requested: number
          sent: number
          started_at: string | null
          status: string
          target_uid: string
          thread_stats: Json
          threads: number
          updated_at: string
          used_ip: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          credits_spent?: number
          current_ip?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          ip_rotations?: number
          last_error?: string | null
          last_tick_at?: string | null
          mode?: string
          nick_prefix?: string
          player?: Json | null
          refunded_credits?: number
          refunded_visits?: number
          region?: string
          requested: number
          sent?: number
          started_at?: string | null
          status?: string
          target_uid: string
          thread_stats?: Json
          threads?: number
          updated_at?: string
          used_ip?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          credits_spent?: number
          current_ip?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          ip_rotations?: number
          last_error?: string | null
          last_tick_at?: string | null
          mode?: string
          nick_prefix?: string
          player?: Json | null
          refunded_credits?: number
          refunded_visits?: number
          region?: string
          requested?: number
          sent?: number
          started_at?: string | null
          status?: string
          target_uid?: string
          thread_stats?: Json
          threads?: number
          updated_at?: string
          used_ip?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      rate_limit_hit: {
        Args: {
          _block_seconds?: number
          _bucket: string
          _limit: number
          _window_seconds: number
        }
        Returns: Json
      }
      rate_limit_reset: { Args: { _bucket: string }; Returns: undefined }
      reset_daily_credits: { Args: never; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
