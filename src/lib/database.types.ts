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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      athletes: {
        Row: {
          birth_date: string | null
          created_at: string
          full_name: string
          id: string
          notes: string | null
          sex: string
          updated_at: string
        }
        Insert: {
          birth_date?: string | null
          created_at?: string
          full_name: string
          id?: string
          notes?: string | null
          sex: string
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          created_at?: string
          full_name?: string
          id?: string
          notes?: string | null
          sex?: string
          updated_at?: string
        }
        Relationships: []
      }
      attempts: {
        Row: {
          attempt_number: number
          entry_id: string
          id: string
          lift: Database["public"]["Enums"]["lift_kind"]
          logged_at: string | null
          logged_by: string | null
          meet_id: string
          result: Database["public"]["Enums"]["attempt_result"] | null
          updated_at: string
          weight: number | null
        }
        Insert: {
          attempt_number: number
          entry_id: string
          id?: string
          lift: Database["public"]["Enums"]["lift_kind"]
          logged_at?: string | null
          logged_by?: string | null
          meet_id: string
          result?: Database["public"]["Enums"]["attempt_result"] | null
          updated_at?: string
          weight?: number | null
        }
        Update: {
          attempt_number?: number
          entry_id?: string
          id?: string
          lift?: Database["public"]["Enums"]["lift_kind"]
          logged_at?: string | null
          logged_by?: string | null
          meet_id?: string
          result?: Database["public"]["Enums"]["attempt_result"] | null
          updated_at?: string
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "attempts_entry_id_meet_id_fkey"
            columns: ["entry_id", "meet_id"]
            isOneToOne: false
            referencedRelation: "entries"
            referencedColumns: ["id", "meet_id"]
          },
        ]
      }
      divisions: {
        Row: {
          age_category: string
          age_max: number | null
          age_min: number | null
          code: string
          id: string
          label: string
          meet_id: string
          order_index: number
          sex: string
          weight_class_max: number | null
        }
        Insert: {
          age_category: string
          age_max?: number | null
          age_min?: number | null
          code: string
          id?: string
          label: string
          meet_id: string
          order_index?: number
          sex: string
          weight_class_max?: number | null
        }
        Update: {
          age_category?: string
          age_max?: number | null
          age_min?: number | null
          code?: string
          id?: string
          label?: string
          meet_id?: string
          order_index?: number
          sex?: string
          weight_class_max?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "divisions_meet_id_fkey"
            columns: ["meet_id"]
            isOneToOne: false
            referencedRelation: "meets"
            referencedColumns: ["id"]
          },
        ]
      }
      entries: {
        Row: {
          athlete_id: string | null
          bodyweight: number | null
          created_at: string
          display_name: string
          flight_id: string
          id: string
          lot_number: number | null
          meet_id: string
          rack_height_bench: number | null
          rack_height_squat: number | null
          status: string
          updated_at: string
        }
        Insert: {
          athlete_id?: string | null
          bodyweight?: number | null
          created_at?: string
          display_name: string
          flight_id: string
          id?: string
          lot_number?: number | null
          meet_id: string
          rack_height_bench?: number | null
          rack_height_squat?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          athlete_id?: string | null
          bodyweight?: number | null
          created_at?: string
          display_name?: string
          flight_id?: string
          id?: string
          lot_number?: number | null
          meet_id?: string
          rack_height_bench?: number | null
          rack_height_squat?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "entries_athlete_id_fkey"
            columns: ["athlete_id"]
            isOneToOne: false
            referencedRelation: "athletes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entries_flight_id_fkey"
            columns: ["flight_id"]
            isOneToOne: false
            referencedRelation: "flights"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entries_meet_id_fkey"
            columns: ["meet_id"]
            isOneToOne: false
            referencedRelation: "meets"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_divisions: {
        Row: {
          division_id: string
          entry_id: string
          is_primary: boolean
          meet_id: string
        }
        Insert: {
          division_id: string
          entry_id: string
          is_primary?: boolean
          meet_id: string
        }
        Update: {
          division_id?: string
          entry_id?: string
          is_primary?: boolean
          meet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_divisions_division_id_meet_id_fkey"
            columns: ["division_id", "meet_id"]
            isOneToOne: false
            referencedRelation: "divisions"
            referencedColumns: ["id", "meet_id"]
          },
          {
            foreignKeyName: "entry_divisions_entry_id_meet_id_fkey"
            columns: ["entry_id", "meet_id"]
            isOneToOne: false
            referencedRelation: "entries"
            referencedColumns: ["id", "meet_id"]
          },
          {
            foreignKeyName: "entry_divisions_meet_id_fkey"
            columns: ["meet_id"]
            isOneToOne: false
            referencedRelation: "meets"
            referencedColumns: ["id"]
          },
        ]
      }
      flights: {
        Row: {
          id: string
          meet_id: string
          name: string
          order_index: number
          platform_id: string
        }
        Insert: {
          id?: string
          meet_id: string
          name: string
          order_index?: number
          platform_id: string
        }
        Update: {
          id?: string
          meet_id?: string
          name?: string
          order_index?: number
          platform_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flights_meet_id_fkey"
            columns: ["meet_id"]
            isOneToOne: false
            referencedRelation: "meets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flights_platform_fk"
            columns: ["platform_id", "meet_id"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["id", "meet_id"]
          },
        ]
      }
      meet_events: {
        Row: {
          actor_id: string | null
          after: Json | null
          attempt_id: string | null
          before: Json | null
          client_mutation_id: string | null
          created_at: string
          entry_id: string | null
          id: number
          kind: string
          meet_id: string
        }
        Insert: {
          actor_id?: string | null
          after?: Json | null
          attempt_id?: string | null
          before?: Json | null
          client_mutation_id?: string | null
          created_at?: string
          entry_id?: string | null
          id?: never
          kind: string
          meet_id: string
        }
        Update: {
          actor_id?: string | null
          after?: Json | null
          attempt_id?: string | null
          before?: Json | null
          client_mutation_id?: string | null
          created_at?: string
          entry_id?: string | null
          id?: never
          kind?: string
          meet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meet_events_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meet_events_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meet_events_meet_id_fkey"
            columns: ["meet_id"]
            isOneToOne: false
            referencedRelation: "meets"
            referencedColumns: ["id"]
          },
        ]
      }
      meet_staff: {
        Row: {
          created_at: string
          meet_id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          meet_id: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          meet_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meet_staff_meet_id_fkey"
            columns: ["meet_id"]
            isOneToOne: false
            referencedRelation: "meets"
            referencedColumns: ["id"]
          },
        ]
      }
      meets: {
        Row: {
          age_basis: string
          created_at: string
          id: string
          meet_date: string
          name: string
          status: string
          units: string
          updated_at: string
          venue: string | null
        }
        Insert: {
          age_basis?: string
          created_at?: string
          id?: string
          meet_date: string
          name: string
          status?: string
          units?: string
          updated_at?: string
          venue?: string | null
        }
        Update: {
          age_basis?: string
          created_at?: string
          id?: string
          meet_date?: string
          name?: string
          status?: string
          units?: string
          updated_at?: string
          venue?: string | null
        }
        Relationships: []
      }
      platforms: {
        Row: {
          created_at: string
          current_flight_id: string | null
          current_lift: Database["public"]["Enums"]["lift_kind"]
          id: string
          meet_id: string
          name: string
          number: number
        }
        Insert: {
          created_at?: string
          current_flight_id?: string | null
          current_lift?: Database["public"]["Enums"]["lift_kind"]
          id?: string
          meet_id: string
          name: string
          number: number
        }
        Update: {
          created_at?: string
          current_flight_id?: string | null
          current_lift?: Database["public"]["Enums"]["lift_kind"]
          id?: string
          meet_id?: string
          name?: string
          number?: number
        }
        Relationships: [
          {
            foreignKeyName: "platforms_current_flight_fk"
            columns: ["current_flight_id", "meet_id"]
            isOneToOne: false
            referencedRelation: "flights"
            referencedColumns: ["id", "meet_id"]
          },
          {
            foreignKeyName: "platforms_meet_id_fkey"
            columns: ["meet_id"]
            isOneToOne: false
            referencedRelation: "meets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      age_band: { Args: { dob: string; on_date: string }; Returns: string }
      apply_mutation: {
        Args: {
          p_attempt_id: string
          p_client_mutation_id: string
          p_kind: string
          p_result?: string
          p_weight?: number
        }
        Returns: Json
      }
      assign_divisions: { Args: { p_entry_id: string }; Returns: Json }
      ensure_division: {
        Args: {
          p_age_category: string
          p_ceiling_kg: number
          p_meet_id: string
          p_sex: string
        }
        Returns: string
      }
      import_entry: {
        Args: {
          p_birth_date?: string
          p_flight_id: string
          p_lot?: number
          p_meet_id: string
          p_name: string
          p_sex: string
        }
        Returns: Json
      }
      is_any_meet_staff: { Args: never; Returns: boolean }
      is_meet_owner: { Args: { m: string }; Returns: boolean }
      is_meet_public: { Args: { m: string }; Returns: boolean }
      is_meet_staff: { Args: { m: string }; Returns: boolean }
      meet_has_staff: { Args: { m: string }; Returns: boolean }
      set_bodyweight: {
        Args: { p_bodyweight: number; p_entry_id: string }
        Returns: Json
      }
      set_platform_focus: {
        Args: { p_flight_id?: string; p_lift?: string; p_platform_id: string }
        Returns: Json
      }
      set_rack_height: {
        Args: { p_entry_id: string; p_height: number; p_lift: string }
        Returns: Json
      }
      weight_class_ceiling_kg: {
        Args: { p_bodyweight_lb: number; p_sex: string }
        Returns: number
      }
      weight_class_code: {
        Args: { p_ceiling_kg: number; p_sex: string }
        Returns: string
      }
    }
    Enums: {
      attempt_result: "good" | "no"
      lift_kind: "squat" | "bench" | "deadlift"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      attempt_result: ["good", "no"],
      lift_kind: ["squat", "bench", "deadlift"],
    },
  },
} as const
