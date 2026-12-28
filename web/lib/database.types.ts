
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "allocations": {
                  Row: {
                    "claim_id": string,"decided_at": string | null,"decided_by": string | null,"decision": string | null,"fund_id": string,"id": string,"month": string,"over_cap": boolean,"place": number,"proposed_sen": number
                  }
                  ComputedFields: never
                  Insert: {
                    "claim_id": string,"decided_at"?: string | null,"decided_by"?: string | null,"decision"?: string | null,"fund_id": string,"id"?: string,"month": string,"over_cap"?: boolean,"place": number,"proposed_sen": number
                  }
                  Update: {
                    "claim_id"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision"?: string | null,"fund_id"?: string,"id"?: string,"month"?: string,"over_cap"?: boolean,"place"?: number,"proposed_sen"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "allocations_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: false
      referencedRelation: "claims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "allocations_fund_id_fkey"
      columns: ["fund_id"]
isOneToOne: false
      referencedRelation: "funds"
      referencedColumns: ["id"]
    }
                  ]
                },"animal_risk": {
                  Row: {
                    "animal_id": string,"fund_id": string,"model_version": string,"risk": number,"scored_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "animal_id": string,"fund_id": string,"model_version": string,"risk": number,"scored_at"?: string
                  }
                  Update: {
                    "animal_id"?: string,"fund_id"?: string,"model_version"?: string,"risk"?: number,"scored_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "animal_risk_animal_id_fkey"
      columns: ["animal_id"]
isOneToOne: true
      referencedRelation: "animals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animal_risk_fund_id_fkey"
      columns: ["fund_id"]
isOneToOne: false
      referencedRelation: "funds"
      referencedColumns: ["id"]
    }
                  ]
                },"animals": {
                  Row: {
                    "adopted": boolean,"created_at": string,"facts": NonNullable<Json>,"fund_id": string,"id": string,"in_care_confirmed_at": string,"listed_on": string,"name": string,"picture": string | null,"rescuer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "adopted"?: boolean,"created_at"?: string,"facts": NonNullable<Json>,"fund_id": string,"id"?: string,"in_care_confirmed_at"?: string,"listed_on"?: string,"name": string,"picture"?: string | null,"rescuer_id": string
                  }
                  Update: {
                    "adopted"?: boolean,"created_at"?: string,"facts"?: NonNullable<Json>,"fund_id"?: string,"id"?: string,"in_care_confirmed_at"?: string,"listed_on"?: string,"name"?: string,"picture"?: string | null,"rescuer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "animals_fund_id_fkey"
      columns: ["fund_id"]
isOneToOne: false
      referencedRelation: "funds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "animals_rescuer_id_fkey"
      columns: ["rescuer_id"]
isOneToOne: false
      referencedRelation: "rescuers"
      referencedColumns: ["id"]
    }
                  ]
                },"appeal_views": {
                  Row: {
                    "appeal_id": string,"first_seen_at": string,"opened_give": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appeal_id": string,"first_seen_at"?: string,"opened_give"?: boolean,"user_id": string
                  }
                  Update: {
                    "appeal_id"?: string,"first_seen_at"?: string,"opened_give"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appeal_views_appeal_id_fkey"
      columns: ["appeal_id"]
isOneToOne: false
      referencedRelation: "appeals"
      referencedColumns: ["id"]
    }
                  ]
                },"appeals": {
                  Row: {
                    "animal_id": string,"body": string,"confirmed_true_at": string,"fund_id": string,"id": string,"live": boolean,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "animal_id": string,"body": string,"confirmed_true_at": string,"fund_id": string,"id"?: string,"live"?: boolean,"version": number
                  }
                  Update: {
                    "animal_id"?: string,"body"?: string,"confirmed_true_at"?: string,"fund_id"?: string,"id"?: string,"live"?: boolean,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "appeals_animal_id_fkey"
      columns: ["animal_id"]
isOneToOne: false
      referencedRelation: "animals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appeals_fund_id_fkey"
      columns: ["fund_id"]
isOneToOne: false
      referencedRelation: "funds"
      referencedColumns: ["id"]
    }
                  ]
                },"claims": {
                  Row: {
                    "amount_sen": number,"animal_id": string,"created_at": string,"fund_id": string,"id": string,"paid_sen": number,"pay_to": string,"purpose": string,"reason": string | null,"rescuer_id": string,"status": Database["public"]['Enums']["claim_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_sen": number,"animal_id": string,"created_at"?: string,"fund_id": string,"id"?: string,"paid_sen"?: number,"pay_to": string,"purpose": string,"reason"?: string | null,"rescuer_id": string,"status"?: Database["public"]['Enums']["claim_status"]
                  }
                  Update: {
                    "amount_sen"?: number,"animal_id"?: string,"created_at"?: string,"fund_id"?: string,"id"?: string,"paid_sen"?: number,"pay_to"?: string,"purpose"?: string,"reason"?: string | null,"rescuer_id"?: string,"status"?: Database["public"]['Enums']["claim_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "claims_animal_id_fkey"
      columns: ["animal_id"]
isOneToOne: false
      referencedRelation: "animals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "claims_fund_id_fkey"
      columns: ["fund_id"]
isOneToOne: false
      referencedRelation: "funds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "claims_rescuer_id_fkey"
      columns: ["rescuer_id"]
isOneToOne: false
      referencedRelation: "rescuers"
      referencedColumns: ["id"]
    }
                  ]
                },"funds": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_demo": boolean,"name": string,"rescuer_cap": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_demo"?: boolean,"name": string,"rescuer_cap"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_demo"?: boolean,"name"?: string,"rescuer_cap"?: number
                  }
                  Relationships: [
                    
                  ]
                },"gifts": {
                  Row: {
                    "animal_id": string | null,"cadence": Database["public"]['Enums']["gift_cadence"],"charge_sen": number,"created_at": string,"event_key": string,"fund_id": string,"id": string,"next_charge_on": string | null,"simulated": boolean,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "animal_id"?: string | null,"cadence": Database["public"]['Enums']["gift_cadence"],"charge_sen": number,"created_at"?: string,"event_key": string,"fund_id": string,"id"?: string,"next_charge_on"?: string | null,"simulated"?: boolean,"user_id"?: string | null
                  }
                  Update: {
                    "animal_id"?: string | null,"cadence"?: Database["public"]['Enums']["gift_cadence"],"charge_sen"?: number,"created_at"?: string,"event_key"?: string,"fund_id"?: string,"id"?: string,"next_charge_on"?: string | null,"simulated"?: boolean,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "gifts_animal_id_fkey"
      columns: ["animal_id"]
isOneToOne: false
      referencedRelation: "animals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gifts_fund_id_fkey"
      columns: ["fund_id"]
isOneToOne: false
      referencedRelation: "funds"
      referencedColumns: ["id"]
    }
                  ]
                },"ledger": {
                  Row: {
                    "amount_sen": number,"animal_id": string | null,"claim_id": string | null,"event_key": string,"fund_id": string,"happened_at": string,"id": number,"kind": Database["public"]['Enums']["ledger_kind"],"note": string,"simulated": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_sen": number,"animal_id"?: string | null,"claim_id"?: string | null,"event_key": string,"fund_id": string,"happened_at"?: string,"id"?: never,"kind": Database["public"]['Enums']["ledger_kind"],"note": string,"simulated"?: boolean
                  }
                  Update: {
                    "amount_sen"?: number,"animal_id"?: string | null,"claim_id"?: string | null,"event_key"?: string,"fund_id"?: string,"happened_at"?: string,"id"?: never,"kind"?: Database["public"]['Enums']["ledger_kind"],"note"?: string,"simulated"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "ledger_animal_id_fkey"
      columns: ["animal_id"]
isOneToOne: false
      referencedRelation: "animals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ledger_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: false
      referencedRelation: "claims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ledger_fund_id_fkey"
      columns: ["fund_id"]
isOneToOne: false
      referencedRelation: "funds"
      referencedColumns: ["id"]
    }
                  ]
                },"members": {
                  Row: {
                    "fund_id": string,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fund_id": string,"role"?: Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "fund_id"?: string,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "members_fund_id_fkey"
      columns: ["fund_id"]
isOneToOne: false
      referencedRelation: "funds"
      referencedColumns: ["id"]
    }
                  ]
                },"receipts": {
                  Row: {
                    "claim_id": string,"exact_hash": string,"fund_id": string,"image": string,"look_hash": unknown
                  }
                  ComputedFields: never
                  Insert: {
                    "claim_id": string,"exact_hash": string,"fund_id": string,"image": string,"look_hash": unknown
                  }
                  Update: {
                    "claim_id"?: string,"exact_hash"?: string,"fund_id"?: string,"image"?: string,"look_hash"?: unknown
                  }
                  Relationships: [
                    {
      foreignKeyName: "receipts_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: true
      referencedRelation: "claims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "receipts_fund_id_fkey"
      columns: ["fund_id"]
isOneToOne: false
      referencedRelation: "funds"
      referencedColumns: ["id"]
    }
                  ]
                },"rescuers": {
                  Row: {
                    "display_name": string,"fund_id": string,"id": string,"user_id": string | null,"verified": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "display_name": string,"fund_id": string,"id"?: string,"user_id"?: string | null,"verified"?: boolean
                  }
                  Update: {
                    "display_name"?: string,"fund_id"?: string,"id"?: string,"user_id"?: string | null,"verified"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "rescuers_fund_id_fkey"
      columns: ["fund_id"]
isOneToOne: false
      referencedRelation: "funds"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "animal_costs":
{ Args: { "fund": string }; Returns: {
              "animal_id": string,"covered_sen": number,"needed_sen": number
            }[]
                           },
"appeal_results":
{ Args: { "animal": string }; Returns: {
              "body": string,"opened": number,"version": number,"views": number
            }[]
                           },
"confirm_in_care":
{ Args: { "adopted"?: boolean,"animal": string }; Returns: undefined
                           },
"decide":
{ Args: { "allocation": string,"decision": string,"reason"?: string }; Returns: undefined
                           },
"fund_totals":
{ Args: { "fund": string }; Returns: {
              "animals_helped": number,"balance_sen": number,"fees_sen": number,"gifts_sen": number,"payouts_sen": number
            }[]
                           },
"gift_fee_sen":
{ Args: { "cadence": Database["public"]['Enums']["gift_cadence"],"charge_sen": number }; Returns: number
                           },
"give":
{ Args: { "amount_sen": number,"animal"?: string,"cadence": Database["public"]['Enums']["gift_cadence"],"event_key": string,"fund": string }; Returns: string
                           },
"opened_give":
{ Args: { "appeal": string }; Returns: undefined
                           },
"publish_appeal":
{ Args: { "animal": string,"everything_is_true": boolean,"versions": (string)[] }; Returns: undefined
                           },
"receipt_matches":
{ Args: { "fund": string }; Returns: {
              "claim_id": string,"exact": boolean,"other_claim_id": string
            }[]
                           },
"resubmit_claim":
{ Args: { "claim": string }; Returns: undefined
                           },
"run_allocation":
{ Args: { "fund": string }; Returns: number
                           },
"save_animal":
{ Args: { "facts": Json,"fund": string,"listed_on": string,"name": string }; Returns: string
                           },
"see_appeal":
{ Args: { "animal": string }; Returns: {
              "body": string,"id": string
            }[]
                           },
"set_verified":
{ Args: { "rescuer": string,"verified": boolean }; Returns: undefined
                           },
"start_demo":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"stop_gift":
{ Args: { "gift": string }; Returns: undefined
                           },
"submit_claim":
{ Args: { "amount_sen": number,"animal": string,"look_hash": string,"pay_to": string,"purpose": string,"receipt": string }; Returns: string
                           },
"switch_demo_role":
{ Args: { "fund": string,"role": Database["public"]['Enums']["member_role"] }; Returns: undefined
                           }
          }
          Enums: {
            "claim_status": "submitted"|"held"|"rejected"|"part_paid"|"paid","gift_cadence": "once"|"monthly"|"quarterly","ledger_kind": "gift"|"fee"|"payout"|"correction","member_role": "supporter"|"rescuer"|"operator"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "claim_status": ["submitted", "held", "rejected", "part_paid", "paid"],"gift_cadence": ["once", "monthly", "quarterly"],"ledger_kind": ["gift", "fee", "payout", "correction"],"member_role": ["supporter", "rescuer", "operator"]
          }
        }
} as const
