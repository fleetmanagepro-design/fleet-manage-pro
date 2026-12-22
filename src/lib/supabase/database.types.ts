
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "audit_logs": {
                  Row: {
                    "action": Database["public"]['Enums']["audit_action"],"actor_id": string | null,"created_at": string,"id": string,"new_data": Json | null,"old_data": Json | null,"organization_id": string,"record_id": string | null,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": Database["public"]['Enums']["audit_action"],"actor_id"?: string | null,"created_at"?: string,"id"?: string,"new_data"?: Json | null,"old_data"?: Json | null,"organization_id": string,"record_id"?: string | null,"table_name": string
                  }
                  Update: {
                    "action"?: Database["public"]['Enums']["audit_action"],"actor_id"?: string | null,"created_at"?: string,"id"?: string,"new_data"?: Json | null,"old_data"?: Json | null,"organization_id"?: string,"record_id"?: string | null,"table_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"comments": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string,"deleted_at": string | null,"deleted_by": string | null,"driver_id": string | null,"entity_type": string,"id": string,"load_id": string | null,"organization_id": string,"trailer_id": string | null,"truck_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"driver_id"?: string | null,"entity_type": string,"id"?: string,"load_id"?: string | null,"organization_id": string,"trailer_id"?: string | null,"truck_id"?: string | null
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"driver_id"?: string | null,"entity_type"?: string,"id"?: string,"load_id"?: string | null,"organization_id"?: string,"trailer_id"?: string | null,"truck_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_organization_id_driver_id_fkey"
      columns: ["organization_id","driver_id"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "comments_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_organization_id_load_id_fkey"
      columns: ["organization_id","load_id"]
isOneToOne: false
      referencedRelation: "loads"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "comments_organization_id_trailer_id_fkey"
      columns: ["organization_id","trailer_id"]
isOneToOne: false
      referencedRelation: "trailers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "comments_organization_id_truck_id_fkey"
      columns: ["organization_id","truck_id"]
isOneToOne: false
      referencedRelation: "trucks"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"customer_contacts": {
                  Row: {
                    "created_at": string,"created_by": string | null,"customer_id": string,"email": string | null,"id": string,"name": string,"organization_id": string,"phone": string | null,"role": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"customer_id": string,"email"?: string | null,"id"?: string,"name": string,"organization_id": string,"phone"?: string | null,"role"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"customer_id"?: string,"email"?: string | null,"id"?: string,"name"?: string,"organization_id"?: string,"phone"?: string | null,"role"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_contacts_organization_id_customer_id_fkey"
      columns: ["organization_id","customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "customer_contacts_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"customers": {
                  Row: {
                    "address_line1": string | null,"archived_at": string | null,"archived_by": string | null,"billing_email": string | null,"city": string | null,"created_at": string,"created_by": string | null,"customer_type": Database["public"]['Enums']["customer_type"],"do_not_use_reason": string | null,"id": string,"mc_number": string | null,"name": string,"notes": string | null,"organization_id": string,"payment_terms_days": number,"phone": string | null,"state": string | null,"status": Database["public"]['Enums']["customer_status"],"updated_at": string,"zip": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line1"?: string | null,"archived_at"?: string | null,"archived_by"?: string | null,"billing_email"?: string | null,"city"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_type"?: Database["public"]['Enums']["customer_type"],"do_not_use_reason"?: string | null,"id"?: string,"mc_number"?: string | null,"name": string,"notes"?: string | null,"organization_id": string,"payment_terms_days"?: number,"phone"?: string | null,"state"?: string | null,"status"?: Database["public"]['Enums']["customer_status"],"updated_at"?: string,"zip"?: string | null
                  }
                  Update: {
                    "address_line1"?: string | null,"archived_at"?: string | null,"archived_by"?: string | null,"billing_email"?: string | null,"city"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_type"?: Database["public"]['Enums']["customer_type"],"do_not_use_reason"?: string | null,"id"?: string,"mc_number"?: string | null,"name"?: string,"notes"?: string | null,"organization_id"?: string,"payment_terms_days"?: number,"phone"?: string | null,"state"?: string | null,"status"?: Database["public"]['Enums']["customer_status"],"updated_at"?: string,"zip"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"dispatch_team_members": {
                  Row: {
                    "created_at": string,"created_by": string | null,"organization_id": string,"team_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"organization_id": string,"team_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"organization_id"?: string,"team_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dispatch_team_members_organization_id_team_id_fkey"
      columns: ["organization_id","team_id"]
isOneToOne: false
      referencedRelation: "dispatch_teams"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "dispatch_team_members_organization_id_user_id_fkey"
      columns: ["organization_id","user_id"]
isOneToOne: true
      referencedRelation: "organization_members"
      referencedColumns: ["organization_id","user_id"]
    }
                  ]
                },"dispatch_teams": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"leader_id": string | null,"name": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"leader_id"?: string | null,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"leader_id"?: string | null,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dispatch_teams_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dispatch_teams_organization_id_leader_id_fkey"
      columns: ["organization_id","leader_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["organization_id","user_id"]
    }
                  ]
                },"documents": {
                  Row: {
                    "archived_at": string | null,"archived_by": string | null,"doc_type": string,"driver_id": string | null,"entity_type": string,"expires_on": string | null,"file_name": string,"id": string,"mime_type": string,"notes": string | null,"organization_id": string,"size_bytes": number,"storage_path": string,"trailer_id": string | null,"truck_id": string | null,"uploaded_at": string,"uploaded_by": string | null,"work_order_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"archived_by"?: string | null,"doc_type": string,"driver_id"?: string | null,"entity_type": string,"expires_on"?: string | null,"file_name": string,"id"?: string,"mime_type": string,"notes"?: string | null,"organization_id": string,"size_bytes": number,"storage_path": string,"trailer_id"?: string | null,"truck_id"?: string | null,"uploaded_at"?: string,"uploaded_by"?: string | null,"work_order_id"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"archived_by"?: string | null,"doc_type"?: string,"driver_id"?: string | null,"entity_type"?: string,"expires_on"?: string | null,"file_name"?: string,"id"?: string,"mime_type"?: string,"notes"?: string | null,"organization_id"?: string,"size_bytes"?: number,"storage_path"?: string,"trailer_id"?: string | null,"truck_id"?: string | null,"uploaded_at"?: string,"uploaded_by"?: string | null,"work_order_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_organization_id_driver_id_fkey"
      columns: ["organization_id","driver_id"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "documents_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_organization_id_trailer_id_fkey"
      columns: ["organization_id","trailer_id"]
isOneToOne: false
      referencedRelation: "trailers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "documents_organization_id_truck_id_fkey"
      columns: ["organization_id","truck_id"]
isOneToOne: false
      referencedRelation: "trucks"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "documents_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"driver_deductions": {
                  Row: {
                    "amount_cents": number | null,"created_at": string,"created_by": string | null,"driver_id": string,"ends_on": string | null,"free_miles": number | null,"id": string,"kind": Database["public"]['Enums']["deduction_kind"],"name": string,"notes": string | null,"organization_id": string,"percent": number | null,"rate_cents_per_mile": number | null,"starts_on": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents"?: number | null,"created_at"?: string,"created_by"?: string | null,"driver_id": string,"ends_on"?: string | null,"free_miles"?: number | null,"id"?: string,"kind": Database["public"]['Enums']["deduction_kind"],"name": string,"notes"?: string | null,"organization_id": string,"percent"?: number | null,"rate_cents_per_mile"?: number | null,"starts_on": string,"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number | null,"created_at"?: string,"created_by"?: string | null,"driver_id"?: string,"ends_on"?: string | null,"free_miles"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["deduction_kind"],"name"?: string,"notes"?: string | null,"organization_id"?: string,"percent"?: number | null,"rate_cents_per_mile"?: number | null,"starts_on"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "driver_deductions_organization_id_driver_id_fkey"
      columns: ["organization_id","driver_id"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "driver_deductions_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"driver_pay_rules": {
                  Row: {
                    "created_at": string,"created_by": string | null,"detention_pay_cents_per_hour": number,"driver_id": string,"effective_from": string,"flat_cents": number | null,"id": string,"miles_basis": Database["public"]['Enums']["miles_basis"] | null,"notes": string | null,"organization_id": string,"pay_type": Database["public"]['Enums']["pay_type"],"percent": number | null,"percent_basis": Database["public"]['Enums']["percent_basis"] | null,"rate_cents_per_mile": number | null,"stop_pay_cents": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"detention_pay_cents_per_hour"?: number,"driver_id": string,"effective_from": string,"flat_cents"?: number | null,"id"?: string,"miles_basis"?: Database["public"]['Enums']["miles_basis"] | null,"notes"?: string | null,"organization_id": string,"pay_type": Database["public"]['Enums']["pay_type"],"percent"?: number | null,"percent_basis"?: Database["public"]['Enums']["percent_basis"] | null,"rate_cents_per_mile"?: number | null,"stop_pay_cents"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"detention_pay_cents_per_hour"?: number,"driver_id"?: string,"effective_from"?: string,"flat_cents"?: number | null,"id"?: string,"miles_basis"?: Database["public"]['Enums']["miles_basis"] | null,"notes"?: string | null,"organization_id"?: string,"pay_type"?: Database["public"]['Enums']["pay_type"],"percent"?: number | null,"percent_basis"?: Database["public"]['Enums']["percent_basis"] | null,"rate_cents_per_mile"?: number | null,"stop_pay_cents"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "driver_pay_rules_organization_id_driver_id_fkey"
      columns: ["organization_id","driver_id"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "driver_pay_rules_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"driver_statement_lines": {
                  Row: {
                    "amount_cents": number,"deduction_id": string | null,"description": string,"detail": string | null,"fee_cents": number | null,"id": string,"line_type": Database["public"]['Enums']["statement_line_type"],"load_id": string | null,"miles": number | null,"organization_id": string,"position": number,"statement_id": string,"value_cents": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"deduction_id"?: string | null,"description": string,"detail"?: string | null,"fee_cents"?: number | null,"id"?: string,"line_type": Database["public"]['Enums']["statement_line_type"],"load_id"?: string | null,"miles"?: number | null,"organization_id": string,"position": number,"statement_id": string,"value_cents"?: number | null
                  }
                  Update: {
                    "amount_cents"?: number,"deduction_id"?: string | null,"description"?: string,"detail"?: string | null,"fee_cents"?: number | null,"id"?: string,"line_type"?: Database["public"]['Enums']["statement_line_type"],"load_id"?: string | null,"miles"?: number | null,"organization_id"?: string,"position"?: number,"statement_id"?: string,"value_cents"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "driver_statement_lines_organization_id_deduction_id_fkey"
      columns: ["organization_id","deduction_id"]
isOneToOne: false
      referencedRelation: "driver_deductions"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "driver_statement_lines_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "driver_statement_lines_organization_id_load_id_fkey"
      columns: ["organization_id","load_id"]
isOneToOne: false
      referencedRelation: "loads"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "driver_statement_lines_organization_id_statement_id_fkey"
      columns: ["organization_id","statement_id"]
isOneToOne: false
      referencedRelation: "driver_statements"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"driver_statements": {
                  Row: {
                    "carried_in_cents": number,"company_fee_cents": number,"deductions_cents": number,"driver_id": string,"extras_cents": number,"finalized_at": string,"finalized_by": string | null,"gross_cents": number,"id": string,"load_count": number,"net_cents": number,"organization_id": string,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null,"week_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "carried_in_cents": number,"company_fee_cents": number,"deductions_cents": number,"driver_id": string,"extras_cents": number,"finalized_at"?: string,"finalized_by"?: string | null,"gross_cents": number,"id"?: string,"load_count": number,"net_cents": number,"organization_id": string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null,"week_start": string
                  }
                  Update: {
                    "carried_in_cents"?: number,"company_fee_cents"?: number,"deductions_cents"?: number,"driver_id"?: string,"extras_cents"?: number,"finalized_at"?: string,"finalized_by"?: string | null,"gross_cents"?: number,"id"?: string,"load_count"?: number,"net_cents"?: number,"organization_id"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null,"week_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "driver_statements_organization_id_driver_id_fkey"
      columns: ["organization_id","driver_id"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "driver_statements_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"drivers": {
                  Row: {
                    "archived_at": string | null,"archived_by": string | null,"cdl_class": Database["public"]['Enums']["cdl_class"] | null,"cdl_expires_on": string | null,"cdl_number": string | null,"cdl_state": string | null,"clearinghouse_checked_on": string | null,"created_at": string,"created_by": string | null,"default_trailer_id": string | null,"default_truck_id": string | null,"dispatcher_id": string | null,"driver_type": Database["public"]['Enums']["driver_type"],"email": string | null,"emergency_contact_name": string | null,"emergency_contact_phone": string | null,"endorsements": (string)[],"first_name": string,"hazmat_expires_on": string | null,"hire_date": string | null,"id": string,"last_name": string,"medical_card_expires_on": string | null,"mvr_checked_on": string | null,"notes": string | null,"organization_id": string,"passport_expires_on": string | null,"phone": string | null,"psp_checked_on": string | null,"restrictions": (string)[],"route_type": Database["public"]['Enums']["driver_route_type"] | null,"status": Database["public"]['Enums']["driver_status"],"tax_classification": Database["public"]['Enums']["driver_tax_classification"] | null,"twic_expires_on": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"archived_by"?: string | null,"cdl_class"?: Database["public"]['Enums']["cdl_class"] | null,"cdl_expires_on"?: string | null,"cdl_number"?: string | null,"cdl_state"?: string | null,"clearinghouse_checked_on"?: string | null,"created_at"?: string,"created_by"?: string | null,"default_trailer_id"?: string | null,"default_truck_id"?: string | null,"dispatcher_id"?: string | null,"driver_type"?: Database["public"]['Enums']["driver_type"],"email"?: string | null,"emergency_contact_name"?: string | null,"emergency_contact_phone"?: string | null,"endorsements"?: (string)[],"first_name": string,"hazmat_expires_on"?: string | null,"hire_date"?: string | null,"id"?: string,"last_name": string,"medical_card_expires_on"?: string | null,"mvr_checked_on"?: string | null,"notes"?: string | null,"organization_id": string,"passport_expires_on"?: string | null,"phone"?: string | null,"psp_checked_on"?: string | null,"restrictions"?: (string)[],"route_type"?: Database["public"]['Enums']["driver_route_type"] | null,"status"?: Database["public"]['Enums']["driver_status"],"tax_classification"?: Database["public"]['Enums']["driver_tax_classification"] | null,"twic_expires_on"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"archived_by"?: string | null,"cdl_class"?: Database["public"]['Enums']["cdl_class"] | null,"cdl_expires_on"?: string | null,"cdl_number"?: string | null,"cdl_state"?: string | null,"clearinghouse_checked_on"?: string | null,"created_at"?: string,"created_by"?: string | null,"default_trailer_id"?: string | null,"default_truck_id"?: string | null,"dispatcher_id"?: string | null,"driver_type"?: Database["public"]['Enums']["driver_type"],"email"?: string | null,"emergency_contact_name"?: string | null,"emergency_contact_phone"?: string | null,"endorsements"?: (string)[],"first_name"?: string,"hazmat_expires_on"?: string | null,"hire_date"?: string | null,"id"?: string,"last_name"?: string,"medical_card_expires_on"?: string | null,"mvr_checked_on"?: string | null,"notes"?: string | null,"organization_id"?: string,"passport_expires_on"?: string | null,"phone"?: string | null,"psp_checked_on"?: string | null,"restrictions"?: (string)[],"route_type"?: Database["public"]['Enums']["driver_route_type"] | null,"status"?: Database["public"]['Enums']["driver_status"],"tax_classification"?: Database["public"]['Enums']["driver_tax_classification"] | null,"twic_expires_on"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "drivers_organization_id_default_trailer_id_fkey"
      columns: ["organization_id","default_trailer_id"]
isOneToOne: false
      referencedRelation: "trailers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "drivers_organization_id_default_truck_id_fkey"
      columns: ["organization_id","default_truck_id"]
isOneToOne: false
      referencedRelation: "trucks"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "drivers_organization_id_dispatcher_id_fkey"
      columns: ["organization_id","dispatcher_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["organization_id","user_id"]
    },{
      foreignKeyName: "drivers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"facilities": {
                  Row: {
                    "address_line1": string | null,"archived_at": string | null,"city": string,"created_at": string,"created_by": string | null,"id": string,"last_used_at": string | null,"name": string,"notes": string | null,"organization_id": string,"state": string,"timezone": string,"updated_at": string,"use_count": number,"zip": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line1"?: string | null,"archived_at"?: string | null,"city": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"last_used_at"?: string | null,"name": string,"notes"?: string | null,"organization_id": string,"state": string,"timezone": string,"updated_at"?: string,"use_count"?: number,"zip"?: string | null
                  }
                  Update: {
                    "address_line1"?: string | null,"archived_at"?: string | null,"city"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"last_used_at"?: string | null,"name"?: string,"notes"?: string | null,"organization_id"?: string,"state"?: string,"timezone"?: string,"updated_at"?: string,"use_count"?: number,"zip"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "facilities_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"insurance_policies": {
                  Row: {
                    "agent_email": string | null,"agent_name": string | null,"agent_phone": string | null,"coverage": string,"created_at": string,"created_by": string | null,"deductible_cents": number | null,"description": string | null,"expires_on": string,"id": string,"insurer": string,"limit_cents": number | null,"notes": string | null,"organization_id": string,"policy_number": string,"premium_cents": number | null,"premium_period": string | null,"starts_on": string,"updated_at": string,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_email"?: string | null,"agent_name"?: string | null,"agent_phone"?: string | null,"coverage": string,"created_at"?: string,"created_by"?: string | null,"deductible_cents"?: number | null,"description"?: string | null,"expires_on": string,"id"?: string,"insurer": string,"limit_cents"?: number | null,"notes"?: string | null,"organization_id": string,"policy_number": string,"premium_cents"?: number | null,"premium_period"?: string | null,"starts_on": string,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "agent_email"?: string | null,"agent_name"?: string | null,"agent_phone"?: string | null,"coverage"?: string,"created_at"?: string,"created_by"?: string | null,"deductible_cents"?: number | null,"description"?: string | null,"expires_on"?: string,"id"?: string,"insurer"?: string,"limit_cents"?: number | null,"notes"?: string | null,"organization_id"?: string,"policy_number"?: string,"premium_cents"?: number | null,"premium_period"?: string | null,"starts_on"?: string,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "insurance_policies_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"insurance_policy_units": {
                  Row: {
                    "added_on": string,"asset_type": Database["public"]['Enums']["asset_type"],"created_at": string,"created_by": string | null,"id": string,"organization_id": string,"policy_id": string,"removed_on": string | null,"trailer_id": string | null,"truck_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_on": string,"asset_type": Database["public"]['Enums']["asset_type"],"created_at"?: string,"created_by"?: string | null,"id"?: string,"organization_id": string,"policy_id": string,"removed_on"?: string | null,"trailer_id"?: string | null,"truck_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "added_on"?: string,"asset_type"?: Database["public"]['Enums']["asset_type"],"created_at"?: string,"created_by"?: string | null,"id"?: string,"organization_id"?: string,"policy_id"?: string,"removed_on"?: string | null,"trailer_id"?: string | null,"truck_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "insurance_policy_units_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "insurance_policy_units_organization_id_policy_id_fkey"
      columns: ["organization_id","policy_id"]
isOneToOne: false
      referencedRelation: "insurance_policies"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "insurance_policy_units_organization_id_trailer_id_fkey"
      columns: ["organization_id","trailer_id"]
isOneToOne: false
      referencedRelation: "trailers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "insurance_policy_units_organization_id_truck_id_fkey"
      columns: ["organization_id","truck_id"]
isOneToOne: false
      referencedRelation: "trucks"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"organization_id": string,"role_ids": (string)[],"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id": string,"role_ids"?: (string)[],"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"organization_id"?: string,"role_ids"?: (string)[],"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"issues": {
                  Row: {
                    "asset_type": Database["public"]['Enums']["asset_type"],"created_at": string,"description": string | null,"id": string,"issue_number": string,"odometer": number | null,"organization_id": string,"priority": Database["public"]['Enums']["issue_priority"],"reported_by": string,"reported_on": string,"resolution_note": string | null,"resolved_at": string | null,"resolved_by": string | null,"status": Database["public"]['Enums']["issue_status"],"title": string,"trailer_id": string | null,"truck_id": string | null,"updated_at": string,"work_order_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_type": Database["public"]['Enums']["asset_type"],"created_at"?: string,"description"?: string | null,"id"?: string,"issue_number": string,"odometer"?: number | null,"organization_id": string,"priority"?: Database["public"]['Enums']["issue_priority"],"reported_by"?: string,"reported_on": string,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: Database["public"]['Enums']["issue_status"],"title": string,"trailer_id"?: string | null,"truck_id"?: string | null,"updated_at"?: string,"work_order_id"?: string | null
                  }
                  Update: {
                    "asset_type"?: Database["public"]['Enums']["asset_type"],"created_at"?: string,"description"?: string | null,"id"?: string,"issue_number"?: string,"odometer"?: number | null,"organization_id"?: string,"priority"?: Database["public"]['Enums']["issue_priority"],"reported_by"?: string,"reported_on"?: string,"resolution_note"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"status"?: Database["public"]['Enums']["issue_status"],"title"?: string,"trailer_id"?: string | null,"truck_id"?: string | null,"updated_at"?: string,"work_order_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "issues_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "issues_organization_id_trailer_id_fkey"
      columns: ["organization_id","trailer_id"]
isOneToOne: false
      referencedRelation: "trailers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "issues_organization_id_truck_id_fkey"
      columns: ["organization_id","truck_id"]
isOneToOne: false
      referencedRelation: "trucks"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "issues_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"load_accessorials": {
                  Row: {
                    "amount_cents": number,"billable_to_customer": boolean,"created_at": string,"created_by": string | null,"id": string,"load_id": string,"notes": string | null,"organization_id": string,"type": Database["public"]['Enums']["accessorial_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"billable_to_customer"?: boolean,"created_at"?: string,"created_by"?: string | null,"id"?: string,"load_id": string,"notes"?: string | null,"organization_id": string,"type": Database["public"]['Enums']["accessorial_type"]
                  }
                  Update: {
                    "amount_cents"?: number,"billable_to_customer"?: boolean,"created_at"?: string,"created_by"?: string | null,"id"?: string,"load_id"?: string,"notes"?: string | null,"organization_id"?: string,"type"?: Database["public"]['Enums']["accessorial_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "load_accessorials_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "load_accessorials_organization_id_load_id_fkey"
      columns: ["organization_id","load_id"]
isOneToOne: false
      referencedRelation: "loads"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"load_driver_items": {
                  Row: {
                    "amount_cents": number,"created_at": string,"created_by": string | null,"description": string,"driver_id": string,"id": string,"load_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"created_by"?: string | null,"description": string,"driver_id": string,"id"?: string,"load_id": string,"organization_id": string
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"created_by"?: string | null,"description"?: string,"driver_id"?: string,"id"?: string,"load_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "load_driver_items_organization_id_driver_id_fkey"
      columns: ["organization_id","driver_id"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "load_driver_items_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "load_driver_items_organization_id_load_id_fkey"
      columns: ["organization_id","load_id"]
isOneToOne: false
      referencedRelation: "loads"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"load_drivers": {
                  Row: {
                    "created_at": string,"driver_id": string,"is_primary": boolean,"load_id": string,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"driver_id": string,"is_primary"?: boolean,"load_id": string,"organization_id": string
                  }
                  Update: {
                    "created_at"?: string,"driver_id"?: string,"is_primary"?: boolean,"load_id"?: string,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "load_drivers_organization_id_driver_id_fkey"
      columns: ["organization_id","driver_id"]
isOneToOne: false
      referencedRelation: "drivers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "load_drivers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "load_drivers_organization_id_load_id_fkey"
      columns: ["organization_id","load_id"]
isOneToOne: false
      referencedRelation: "loads"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"load_events": {
                  Row: {
                    "created_at": string,"created_by": string | null,"from_dispatcher_id": string | null,"from_status": Database["public"]['Enums']["load_status"] | null,"id": string,"kind": Database["public"]['Enums']["load_event_kind"],"load_id": string,"organization_id": string,"reason": string | null,"to_dispatcher_id": string | null,"to_status": Database["public"]['Enums']["load_status"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"from_dispatcher_id"?: string | null,"from_status"?: Database["public"]['Enums']["load_status"] | null,"id"?: string,"kind"?: Database["public"]['Enums']["load_event_kind"],"load_id": string,"organization_id": string,"reason"?: string | null,"to_dispatcher_id"?: string | null,"to_status"?: Database["public"]['Enums']["load_status"] | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"from_dispatcher_id"?: string | null,"from_status"?: Database["public"]['Enums']["load_status"] | null,"id"?: string,"kind"?: Database["public"]['Enums']["load_event_kind"],"load_id"?: string,"organization_id"?: string,"reason"?: string | null,"to_dispatcher_id"?: string | null,"to_status"?: Database["public"]['Enums']["load_status"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "load_events_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "load_events_organization_id_load_id_fkey"
      columns: ["organization_id","load_id"]
isOneToOne: false
      referencedRelation: "loads"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"load_stops": {
                  Row: {
                    "address_line1": string | null,"appointment_end": string | null,"appointment_start": string | null,"arrived_at": string | null,"city": string,"created_at": string,"departed_at": string | null,"facility_name": string | null,"id": string,"load_id": string,"notes": string | null,"organization_id": string,"reference_number": string | null,"sequence": number,"state": string,"stop_type": Database["public"]['Enums']["stop_type"],"timezone": string,"updated_at": string,"zip": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line1"?: string | null,"appointment_end"?: string | null,"appointment_start"?: string | null,"arrived_at"?: string | null,"city": string,"created_at"?: string,"departed_at"?: string | null,"facility_name"?: string | null,"id"?: string,"load_id": string,"notes"?: string | null,"organization_id": string,"reference_number"?: string | null,"sequence": number,"state": string,"stop_type": Database["public"]['Enums']["stop_type"],"timezone": string,"updated_at"?: string,"zip"?: string | null
                  }
                  Update: {
                    "address_line1"?: string | null,"appointment_end"?: string | null,"appointment_start"?: string | null,"arrived_at"?: string | null,"city"?: string,"created_at"?: string,"departed_at"?: string | null,"facility_name"?: string | null,"id"?: string,"load_id"?: string,"notes"?: string | null,"organization_id"?: string,"reference_number"?: string | null,"sequence"?: number,"state"?: string,"stop_type"?: Database["public"]['Enums']["stop_type"],"timezone"?: string,"updated_at"?: string,"zip"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "load_stops_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "load_stops_organization_id_load_id_fkey"
      columns: ["organization_id","load_id"]
isOneToOne: false
      referencedRelation: "loads"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"loads": {
                  Row: {
                    "cancelled_reason": string | null,"commodity": string | null,"created_at": string,"created_by": string | null,"customer_id": string,"customer_reference": string | null,"deadhead_miles": number,"delivered_at": string | null,"dispatcher_id": string | null,"equipment_type": Database["public"]['Enums']["trailer_type"] | null,"fuel_surcharge_cents": number,"id": string,"is_tonu": boolean,"linehaul_cents": number,"load_number": string,"loaded_miles": number | null,"notes": string | null,"organization_id": string,"status": Database["public"]['Enums']["load_status"],"trailer_id": string | null,"truck_id": string | null,"updated_at": string,"weight_lbs": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_reason"?: string | null,"commodity"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id": string,"customer_reference"?: string | null,"deadhead_miles"?: number,"delivered_at"?: string | null,"dispatcher_id"?: string | null,"equipment_type"?: Database["public"]['Enums']["trailer_type"] | null,"fuel_surcharge_cents"?: number,"id"?: string,"is_tonu"?: boolean,"linehaul_cents"?: number,"load_number": string,"loaded_miles"?: number | null,"notes"?: string | null,"organization_id": string,"status"?: Database["public"]['Enums']["load_status"],"trailer_id"?: string | null,"truck_id"?: string | null,"updated_at"?: string,"weight_lbs"?: number | null
                  }
                  Update: {
                    "cancelled_reason"?: string | null,"commodity"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string,"customer_reference"?: string | null,"deadhead_miles"?: number,"delivered_at"?: string | null,"dispatcher_id"?: string | null,"equipment_type"?: Database["public"]['Enums']["trailer_type"] | null,"fuel_surcharge_cents"?: number,"id"?: string,"is_tonu"?: boolean,"linehaul_cents"?: number,"load_number"?: string,"loaded_miles"?: number | null,"notes"?: string | null,"organization_id"?: string,"status"?: Database["public"]['Enums']["load_status"],"trailer_id"?: string | null,"truck_id"?: string | null,"updated_at"?: string,"weight_lbs"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "loads_organization_id_customer_id_fkey"
      columns: ["organization_id","customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "loads_organization_id_dispatcher_id_fkey"
      columns: ["organization_id","dispatcher_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["organization_id","user_id"]
    },{
      foreignKeyName: "loads_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "loads_organization_id_trailer_id_fkey"
      columns: ["organization_id","trailer_id"]
isOneToOne: false
      referencedRelation: "trailers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "loads_organization_id_truck_id_fkey"
      columns: ["organization_id","truck_id"]
isOneToOne: false
      referencedRelation: "trucks"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"member_roles": {
                  Row: {
                    "assigned_by": string | null,"created_at": string,"organization_id": string,"role_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_by"?: string | null,"created_at"?: string,"organization_id": string,"role_id": string,"user_id": string
                  }
                  Update: {
                    "assigned_by"?: string | null,"created_at"?: string,"organization_id"?: string,"role_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_roles_organization_id_role_id_fkey"
      columns: ["organization_id","role_id"]
isOneToOne: false
      referencedRelation: "org_roles"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "member_roles_organization_id_user_id_fkey"
      columns: ["organization_id","user_id"]
isOneToOne: false
      referencedRelation: "organization_members"
      referencedColumns: ["organization_id","user_id"]
    }
                  ]
                },"odometer_readings": {
                  Row: {
                    "asset_type": Database["public"]['Enums']["asset_type"],"created_at": string,"created_by": string | null,"id": string,"is_correction": boolean,"note": string | null,"organization_id": string,"read_on": string,"reading": number,"reading_type": Database["public"]['Enums']["meter_type"],"source": Database["public"]['Enums']["meter_source"],"trailer_id": string | null,"truck_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_type": Database["public"]['Enums']["asset_type"],"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_correction"?: boolean,"note"?: string | null,"organization_id": string,"read_on"?: string,"reading": number,"reading_type": Database["public"]['Enums']["meter_type"],"source"?: Database["public"]['Enums']["meter_source"],"trailer_id"?: string | null,"truck_id"?: string | null
                  }
                  Update: {
                    "asset_type"?: Database["public"]['Enums']["asset_type"],"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_correction"?: boolean,"note"?: string | null,"organization_id"?: string,"read_on"?: string,"reading"?: number,"reading_type"?: Database["public"]['Enums']["meter_type"],"source"?: Database["public"]['Enums']["meter_source"],"trailer_id"?: string | null,"truck_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "odometer_readings_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "odometer_readings_organization_id_trailer_id_fkey"
      columns: ["organization_id","trailer_id"]
isOneToOne: false
      referencedRelation: "trailers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "odometer_readings_organization_id_truck_id_fkey"
      columns: ["organization_id","truck_id"]
isOneToOne: false
      referencedRelation: "trucks"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"org_roles": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"id": string,"name": string,"organization_id": string,"permissions": (string)[],"system_key": Database["public"]['Enums']["org_role"] | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name": string,"organization_id": string,"permissions"?: (string)[],"system_key"?: Database["public"]['Enums']["org_role"] | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name"?: string,"organization_id"?: string,"permissions"?: (string)[],"system_key"?: Database["public"]['Enums']["org_role"] | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "org_roles_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_counters": {
                  Row: {
                    "name": string,"next_value": number,"organization_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "name": string,"next_value": number,"organization_id": string
                  }
                  Update: {
                    "name"?: string,"next_value"?: number,"organization_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_counters_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organization_members": {
                  Row: {
                    "created_at": string,"organization_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"organization_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"organization_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organization_members_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "address_line1": string | null,"city": string | null,"created_at": string,"created_by": string | null,"id": string,"mc_number": string | null,"name": string,"overhead_allocation": string,"state": string | null,"timezone": string,"updated_at": string,"usdot_number": string | null,"zip": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line1"?: string | null,"city"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"mc_number"?: string | null,"name": string,"overhead_allocation"?: string,"state"?: string | null,"timezone"?: string,"updated_at"?: string,"usdot_number"?: string | null,"zip"?: string | null
                  }
                  Update: {
                    "address_line1"?: string | null,"city"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"mc_number"?: string | null,"name"?: string,"overhead_allocation"?: string,"state"?: string | null,"timezone"?: string,"updated_at"?: string,"usdot_number"?: string | null,"zip"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"permissions": {
                  Row: {
                    "area": string,"description": string | null,"key": string,"label": string,"requires": (string)[],"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "area": string,"description"?: string | null,"key": string,"label": string,"requires"?: (string)[],"sort_order": number
                  }
                  Update: {
                    "area"?: string,"description"?: string | null,"key"?: string,"label"?: string,"requires"?: (string)[],"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"pm_schedules": {
                  Row: {
                    "asset_type": Database["public"]['Enums']["asset_type"],"created_at": string,"id": string,"last_done_hours": number | null,"last_done_miles": number | null,"last_done_on": string | null,"last_work_order_id": string | null,"organization_id": string,"pm_template_id": string,"trailer_id": string | null,"truck_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_type": Database["public"]['Enums']["asset_type"],"created_at"?: string,"id"?: string,"last_done_hours"?: number | null,"last_done_miles"?: number | null,"last_done_on"?: string | null,"last_work_order_id"?: string | null,"organization_id": string,"pm_template_id": string,"trailer_id"?: string | null,"truck_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "asset_type"?: Database["public"]['Enums']["asset_type"],"created_at"?: string,"id"?: string,"last_done_hours"?: number | null,"last_done_miles"?: number | null,"last_done_on"?: string | null,"last_work_order_id"?: string | null,"organization_id"?: string,"pm_template_id"?: string,"trailer_id"?: string | null,"truck_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pm_schedules_organization_id_last_work_order_id_fkey"
      columns: ["organization_id","last_work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "pm_schedules_organization_id_pm_template_id_fkey"
      columns: ["organization_id","pm_template_id"]
isOneToOne: false
      referencedRelation: "pm_templates"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "pm_schedules_organization_id_trailer_id_fkey"
      columns: ["organization_id","trailer_id"]
isOneToOne: false
      referencedRelation: "trailers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "pm_schedules_organization_id_truck_id_fkey"
      columns: ["organization_id","truck_id"]
isOneToOne: false
      referencedRelation: "trucks"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"pm_templates": {
                  Row: {
                    "applies_to": Database["public"]['Enums']["pm_applies_to"],"archived_at": string | null,"created_at": string,"id": string,"interval_days": number | null,"interval_hours": number | null,"interval_miles": number | null,"name": string,"organization_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applies_to": Database["public"]['Enums']["pm_applies_to"],"archived_at"?: string | null,"created_at"?: string,"id"?: string,"interval_days"?: number | null,"interval_hours"?: number | null,"interval_miles"?: number | null,"name": string,"organization_id": string,"updated_at"?: string
                  }
                  Update: {
                    "applies_to"?: Database["public"]['Enums']["pm_applies_to"],"archived_at"?: string | null,"created_at"?: string,"id"?: string,"interval_days"?: number | null,"interval_hours"?: number | null,"interval_miles"?: number | null,"name"?: string,"organization_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pm_templates_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"tire_events": {
                  Row: {
                    "asset_type": Database["public"]['Enums']["asset_type"] | null,"cost_cents": number | null,"created_at": string,"created_by": string | null,"event_on": string,"event_type": Database["public"]['Enums']["tire_event_type"],"from_position": string | null,"id": string,"miles": number | null,"note": string | null,"organization_id": string,"position": string | null,"tire_id": string,"trailer_id": string | null,"tread_32nds": number | null,"truck_id": string | null,"work_order_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_type"?: Database["public"]['Enums']["asset_type"] | null,"cost_cents"?: number | null,"created_at"?: string,"created_by"?: string | null,"event_on": string,"event_type": Database["public"]['Enums']["tire_event_type"],"from_position"?: string | null,"id"?: string,"miles"?: number | null,"note"?: string | null,"organization_id": string,"position"?: string | null,"tire_id": string,"trailer_id"?: string | null,"tread_32nds"?: number | null,"truck_id"?: string | null,"work_order_id"?: string | null
                  }
                  Update: {
                    "asset_type"?: Database["public"]['Enums']["asset_type"] | null,"cost_cents"?: number | null,"created_at"?: string,"created_by"?: string | null,"event_on"?: string,"event_type"?: Database["public"]['Enums']["tire_event_type"],"from_position"?: string | null,"id"?: string,"miles"?: number | null,"note"?: string | null,"organization_id"?: string,"position"?: string | null,"tire_id"?: string,"trailer_id"?: string | null,"tread_32nds"?: number | null,"truck_id"?: string | null,"work_order_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tire_events_organization_id_tire_id_fkey"
      columns: ["organization_id","tire_id"]
isOneToOne: false
      referencedRelation: "tires"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "tire_events_organization_id_trailer_id_fkey"
      columns: ["organization_id","trailer_id"]
isOneToOne: false
      referencedRelation: "trailers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "tire_events_organization_id_truck_id_fkey"
      columns: ["organization_id","truck_id"]
isOneToOne: false
      referencedRelation: "trucks"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "tire_events_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"tires": {
                  Row: {
                    "asset_type": Database["public"]['Enums']["asset_type"] | null,"brand": string,"cost_cents": number,"created_at": string,"created_by": string | null,"dot_code": string | null,"id": string,"model": string | null,"notes": string | null,"organization_id": string,"position": string | null,"purchased_on": string | null,"size": string,"status": Database["public"]['Enums']["tire_status"],"trailer_id": string | null,"tread_32nds": number | null,"truck_id": string | null,"updated_at": string,"vendor_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_type"?: Database["public"]['Enums']["asset_type"] | null,"brand": string,"cost_cents"?: number,"created_at"?: string,"created_by"?: string | null,"dot_code"?: string | null,"id"?: string,"model"?: string | null,"notes"?: string | null,"organization_id": string,"position"?: string | null,"purchased_on"?: string | null,"size": string,"status"?: Database["public"]['Enums']["tire_status"],"trailer_id"?: string | null,"tread_32nds"?: number | null,"truck_id"?: string | null,"updated_at"?: string,"vendor_id"?: string | null
                  }
                  Update: {
                    "asset_type"?: Database["public"]['Enums']["asset_type"] | null,"brand"?: string,"cost_cents"?: number,"created_at"?: string,"created_by"?: string | null,"dot_code"?: string | null,"id"?: string,"model"?: string | null,"notes"?: string | null,"organization_id"?: string,"position"?: string | null,"purchased_on"?: string | null,"size"?: string,"status"?: Database["public"]['Enums']["tire_status"],"trailer_id"?: string | null,"tread_32nds"?: number | null,"truck_id"?: string | null,"updated_at"?: string,"vendor_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tires_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tires_organization_id_trailer_id_fkey"
      columns: ["organization_id","trailer_id"]
isOneToOne: false
      referencedRelation: "trailers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "tires_organization_id_truck_id_fkey"
      columns: ["organization_id","truck_id"]
isOneToOne: false
      referencedRelation: "trucks"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "tires_organization_id_vendor_id_fkey"
      columns: ["organization_id","vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"trailers": {
                  Row: {
                    "annual_inspection_on": string | null,"annual_inspection_valid_months": number,"archived_at": string | null,"archived_by": string | null,"created_at": string,"created_by": string | null,"hubodometer": number | null,"id": string,"length_ft": number | null,"make": string | null,"notes": string | null,"organization_id": string,"ownership": Database["public"]['Enums']["ownership_type"],"plate": string | null,"plate_state": string | null,"purchase_date": string | null,"purchase_price_cents": number | null,"reefer_hours": number | null,"registration_expires_on": string | null,"status": Database["public"]['Enums']["asset_status"],"trailer_type": Database["public"]['Enums']["trailer_type"],"unit_number": string,"updated_at": string,"vin": string | null,"wide_single": boolean,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "annual_inspection_on"?: string | null,"annual_inspection_valid_months"?: number,"archived_at"?: string | null,"archived_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"hubodometer"?: number | null,"id"?: string,"length_ft"?: number | null,"make"?: string | null,"notes"?: string | null,"organization_id": string,"ownership"?: Database["public"]['Enums']["ownership_type"],"plate"?: string | null,"plate_state"?: string | null,"purchase_date"?: string | null,"purchase_price_cents"?: number | null,"reefer_hours"?: number | null,"registration_expires_on"?: string | null,"status"?: Database["public"]['Enums']["asset_status"],"trailer_type": Database["public"]['Enums']["trailer_type"],"unit_number": string,"updated_at"?: string,"vin"?: string | null,"wide_single"?: boolean,"year"?: number | null
                  }
                  Update: {
                    "annual_inspection_on"?: string | null,"annual_inspection_valid_months"?: number,"archived_at"?: string | null,"archived_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"hubodometer"?: number | null,"id"?: string,"length_ft"?: number | null,"make"?: string | null,"notes"?: string | null,"organization_id"?: string,"ownership"?: Database["public"]['Enums']["ownership_type"],"plate"?: string | null,"plate_state"?: string | null,"purchase_date"?: string | null,"purchase_price_cents"?: number | null,"reefer_hours"?: number | null,"registration_expires_on"?: string | null,"status"?: Database["public"]['Enums']["asset_status"],"trailer_type"?: Database["public"]['Enums']["trailer_type"],"unit_number"?: string,"updated_at"?: string,"vin"?: string | null,"wide_single"?: boolean,"year"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "trailers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"trucks": {
                  Row: {
                    "annual_inspection_on": string | null,"annual_inspection_valid_months": number,"archived_at": string | null,"archived_by": string | null,"created_at": string,"created_by": string | null,"current_odometer": number | null,"id": string,"insurance_expires_on": string | null,"make": string | null,"model": string | null,"notes": string | null,"organization_id": string,"ownership": Database["public"]['Enums']["ownership_type"],"plate": string | null,"plate_state": string | null,"purchase_date": string | null,"purchase_price_cents": number | null,"registration_expires_on": string | null,"status": Database["public"]['Enums']["asset_status"],"unit_number": string,"updated_at": string,"vin": string,"wide_single": boolean,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "annual_inspection_on"?: string | null,"annual_inspection_valid_months"?: number,"archived_at"?: string | null,"archived_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"current_odometer"?: number | null,"id"?: string,"insurance_expires_on"?: string | null,"make"?: string | null,"model"?: string | null,"notes"?: string | null,"organization_id": string,"ownership"?: Database["public"]['Enums']["ownership_type"],"plate"?: string | null,"plate_state"?: string | null,"purchase_date"?: string | null,"purchase_price_cents"?: number | null,"registration_expires_on"?: string | null,"status"?: Database["public"]['Enums']["asset_status"],"unit_number": string,"updated_at"?: string,"vin": string,"wide_single"?: boolean,"year"?: number | null
                  }
                  Update: {
                    "annual_inspection_on"?: string | null,"annual_inspection_valid_months"?: number,"archived_at"?: string | null,"archived_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"current_odometer"?: number | null,"id"?: string,"insurance_expires_on"?: string | null,"make"?: string | null,"model"?: string | null,"notes"?: string | null,"organization_id"?: string,"ownership"?: Database["public"]['Enums']["ownership_type"],"plate"?: string | null,"plate_state"?: string | null,"purchase_date"?: string | null,"purchase_price_cents"?: number | null,"registration_expires_on"?: string | null,"status"?: Database["public"]['Enums']["asset_status"],"unit_number"?: string,"updated_at"?: string,"vin"?: string,"wide_single"?: boolean,"year"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "trucks_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"us_zip_codes": {
                  Row: {
                    "city": string,"state": string,"timezone": string,"zip": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"state": string,"timezone": string,"zip": string
                  }
                  Update: {
                    "city"?: string,"state"?: string,"timezone"?: string,"zip"?: string
                  }
                  Relationships: [
                    
                  ]
                },"vendors": {
                  Row: {
                    "archived_at": string | null,"city": string | null,"created_at": string,"created_by": string | null,"email": string | null,"id": string,"name": string,"notes": string | null,"organization_id": string,"phone": string | null,"state": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"city"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"id"?: string,"name": string,"notes"?: string | null,"organization_id": string,"phone"?: string | null,"state"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"city"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"id"?: string,"name"?: string,"notes"?: string | null,"organization_id"?: string,"phone"?: string | null,"state"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendors_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"warranties": {
                  Row: {
                    "asset_type": Database["public"]['Enums']["asset_type"],"coverage": string,"created_at": string,"created_by": string | null,"description": string | null,"expires_at_hours": number | null,"expires_at_miles": number | null,"expires_on": string | null,"id": string,"notes": string | null,"organization_id": string,"starts_on": string,"trailer_id": string | null,"truck_id": string | null,"updated_at": string,"vendor_id": string | null,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null,"warranty_number": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_type": Database["public"]['Enums']["asset_type"],"coverage": string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"expires_at_hours"?: number | null,"expires_at_miles"?: number | null,"expires_on"?: string | null,"id"?: string,"notes"?: string | null,"organization_id": string,"starts_on": string,"trailer_id"?: string | null,"truck_id"?: string | null,"updated_at"?: string,"vendor_id"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null,"warranty_number"?: string | null
                  }
                  Update: {
                    "asset_type"?: Database["public"]['Enums']["asset_type"],"coverage"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"expires_at_hours"?: number | null,"expires_at_miles"?: number | null,"expires_on"?: string | null,"id"?: string,"notes"?: string | null,"organization_id"?: string,"starts_on"?: string,"trailer_id"?: string | null,"truck_id"?: string | null,"updated_at"?: string,"vendor_id"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null,"warranty_number"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "warranties_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "warranties_organization_id_trailer_id_fkey"
      columns: ["organization_id","trailer_id"]
isOneToOne: false
      referencedRelation: "trailers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "warranties_organization_id_truck_id_fkey"
      columns: ["organization_id","truck_id"]
isOneToOne: false
      referencedRelation: "trucks"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "warranties_organization_id_vendor_id_fkey"
      columns: ["organization_id","vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"work_order_lines": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string,"id": string,"line_type": Database["public"]['Enums']["work_order_line_type"],"organization_id": string,"quantity": number,"total_cents": number | null,"unit_cost_cents": number,"work_order_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description": string,"id"?: string,"line_type": Database["public"]['Enums']["work_order_line_type"],"organization_id": string,"quantity": number,"total_cents"?: never,"unit_cost_cents": number,"work_order_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"line_type"?: Database["public"]['Enums']["work_order_line_type"],"organization_id"?: string,"quantity"?: number,"total_cents"?: never,"unit_cost_cents"?: number,"work_order_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_order_lines_organization_id_work_order_id_fkey"
      columns: ["organization_id","work_order_id"]
isOneToOne: false
      referencedRelation: "work_orders"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                },"work_orders": {
                  Row: {
                    "asset_type": string,"closed_on": string | null,"created_at": string,"created_by": string | null,"description": string,"downtime_days": number | null,"id": string,"in_house": boolean,"notes": string | null,"odometer_at_service": number | null,"opened_on": string,"organization_id": string,"pm_schedule_id": string | null,"status": Database["public"]['Enums']["work_order_status"],"trailer_id": string | null,"truck_id": string | null,"updated_at": string,"vendor_id": string | null,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null,"warranty_claim_number": string | null,"warranty_id": string | null,"wo_type": Database["public"]['Enums']["work_order_type"],"work_order_number": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_type": string,"closed_on"?: string | null,"created_at"?: string,"created_by"?: string | null,"description": string,"downtime_days"?: number | null,"id"?: string,"in_house"?: boolean,"notes"?: string | null,"odometer_at_service"?: number | null,"opened_on": string,"organization_id": string,"pm_schedule_id"?: string | null,"status"?: Database["public"]['Enums']["work_order_status"],"trailer_id"?: string | null,"truck_id"?: string | null,"updated_at"?: string,"vendor_id"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null,"warranty_claim_number"?: string | null,"warranty_id"?: string | null,"wo_type": Database["public"]['Enums']["work_order_type"],"work_order_number": string
                  }
                  Update: {
                    "asset_type"?: string,"closed_on"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"downtime_days"?: number | null,"id"?: string,"in_house"?: boolean,"notes"?: string | null,"odometer_at_service"?: number | null,"opened_on"?: string,"organization_id"?: string,"pm_schedule_id"?: string | null,"status"?: Database["public"]['Enums']["work_order_status"],"trailer_id"?: string | null,"truck_id"?: string | null,"updated_at"?: string,"vendor_id"?: string | null,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null,"warranty_claim_number"?: string | null,"warranty_id"?: string | null,"wo_type"?: Database["public"]['Enums']["work_order_type"],"work_order_number"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_orders_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_orders_organization_id_pm_schedule_id_fkey"
      columns: ["organization_id","pm_schedule_id"]
isOneToOne: false
      referencedRelation: "pm_schedules"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_orders_organization_id_trailer_id_fkey"
      columns: ["organization_id","trailer_id"]
isOneToOne: false
      referencedRelation: "trailers"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_orders_organization_id_truck_id_fkey"
      columns: ["organization_id","truck_id"]
isOneToOne: false
      referencedRelation: "trucks"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_orders_organization_id_vendor_id_fkey"
      columns: ["organization_id","vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["organization_id","id"]
    },{
      foreignKeyName: "work_orders_organization_id_warranty_id_fkey"
      columns: ["organization_id","warranty_id"]
isOneToOne: false
      referencedRelation: "warranties"
      referencedColumns: ["organization_id","id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"add_tire":
{ Args: { "p_brand": string,"p_cost_cents"?: number,"p_dot_code"?: string,"p_model"?: string,"p_notes"?: string,"p_org": string,"p_purchased_on"?: string,"p_size": string,"p_tread_32nds"?: number,"p_vendor"?: string }; Returns: string
                           },
"archive_document":
{ Args: { "p_document": string }; Returns: undefined
                           },
"asset_meter_estimate":
{ Args: { "p_asset": string,"p_kind": Database["public"]['Enums']["asset_type"],"p_org": string }; Returns: {
              "base_miles": number,"base_on": string,"estimated_miles": number,"miles_since": number
            }[]
                           },
"assign_load":
{ Args: { "p_driver_ids": (string)[],"p_load": string,"p_trailer": string,"p_truck": string }; Returns: undefined
                           },
"assignment_candidates":
{ Args: { "p_drivers": (string)[],"p_org": string,"p_truck": string }; Returns: {
              "driver_ids": (string)[],"id": string,"load_number": string,"stops": Json,"truck_id": string
            }[]
                           },
"can_add_documents":
{ Args: { "p_entity": string,"p_org": string }; Returns: boolean
                           },
"can_edit_load":
{ Args: { "p_load": string }; Returns: boolean
                           },
"can_edit_work_order":
{ Args: { "p_work_order": string }; Returns: boolean
                           },
"can_grant":
{ Args: { "grants_owner": boolean,"org": string,"perms": (string)[] }; Returns: boolean
                           },
"can_grant_roles":
{ Args: { "org": string,"p_role_ids": (string)[] }; Returns: boolean
                           },
"can_manage_member":
{ Args: { "org": string,"p_user": string }; Returns: boolean
                           },
"can_move_driver":
{ Args: { "p_from": string,"p_org": string,"p_to": string }; Returns: boolean
                           },
"can_read_document_file":
{ Args: { "p_name": string }; Returns: boolean
                           },
"can_see_comment_target":
{ Args: { "p_driver": string,"p_entity": string,"p_load": string,"p_org": string,"p_trailer": string,"p_truck": string }; Returns: boolean
                           },
"can_see_dispatcher":
{ Args: { "p_dispatcher": string,"p_org": string }; Returns: boolean
                           },
"can_see_document_entity":
{ Args: { "p_driver": string,"p_org": string,"p_truck": string,"p_work_order": string }; Returns: boolean
                           },
"can_see_driver":
{ Args: { "p_driver": string,"p_org": string }; Returns: boolean
                           },
"can_see_issue_asset":
{ Args: { "p_org": string,"p_truck": string }; Returns: boolean
                           },
"can_see_load":
{ Args: { "p_load": string }; Returns: boolean
                           },
"can_see_truck":
{ Args: { "p_org": string,"p_truck": string }; Returns: boolean
                           },
"can_see_work_order":
{ Args: { "p_work_order": string }; Returns: boolean
                           },
"can_view_documents":
{ Args: { "p_entity": string,"p_org": string }; Returns: boolean
                           },
"can_work_load":
{ Args: { "p_load": string }; Returns: boolean
                           },
"change_load_status":
{ Args: { "p_deadhead_miles"?: number,"p_delivered_at"?: string,"p_load": string,"p_loaded_miles"?: number,"p_reason"?: string,"p_to": Database["public"]['Enums']["load_status"] }; Returns: undefined
                           },
"claim_load":
{ Args: { "p_load": string }; Returns: undefined
                           },
"close_work_order":
{ Args: { "p_closed_on": string,"p_downtime_days"?: number,"p_odometer"?: number,"p_work_order": string }; Returns: undefined
                           },
"covers_dispatcher":
{ Args: { "p_dispatcher": string,"p_org": string }; Returns: boolean
                           },
"create_default_pm_templates":
{ Args: { "p_org": string }; Returns: undefined
                           },
"create_invitation":
{ Args: { "p_email": string,"p_org": string,"p_role_ids": (string)[],"p_token_hash": string }; Returns: string
                           },
"create_organization":
{ Args: { "p_address_line1"?: string,"p_city"?: string,"p_mc_number"?: string,"p_name": string,"p_state"?: string,"p_timezone"?: string,"p_usdot_number"?: string,"p_zip"?: string }; Returns: string
                           },
"create_role":
{ Args: { "p_description": string,"p_name": string,"p_org": string,"p_permissions": (string)[] }; Returns: string
                           },
"delete_comment":
{ Args: { "p_comment": string }; Returns: undefined
                           },
"delete_role":
{ Args: { "p_role": string }; Returns: undefined
                           },
"dismiss_issue":
{ Args: { "p_issue": string,"p_reason": string }; Returns: undefined
                           },
"ensure_pm_schedules":
{ Args: { "p_org": string }; Returns: undefined
                           },
"finalize_driver_statement":
{ Args: { "p_driver": string,"p_header": Json,"p_lines": Json,"p_org": string,"p_week": string }; Returns: string
                           },
"get_invitation_preview":
{ Args: { "p_token": string }; Returns: {
              "email": string,"organization_name": string,"role_names": (string)[],"status": string
            }[]
                           },
"has_permission":
{ Args: { "org": string,"perm": string }; Returns: boolean
                           },
"is_org_member":
{ Args: { "org": string }; Returns: boolean
                           },
"is_org_owner":
{ Args: { "org": string }; Returns: boolean
                           },
"is_platform_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"issue_for_edit":
{ Args: { "p_issue": string }; Returns: {
              "asset_type": Database["public"]['Enums']["asset_type"],
"created_at": string,
"description": string | null,
"id": string,
"issue_number": string,
"odometer": number | null,
"organization_id": string,
"priority": Database["public"]['Enums']["issue_priority"],
"reported_by": string,
"reported_on": string,
"resolution_note": string | null,
"resolved_at": string | null,
"resolved_by": string | null,
"status": Database["public"]['Enums']["issue_status"],
"title": string,
"trailer_id": string | null,
"truck_id": string | null,
"updated_at": string,
"work_order_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "issues"
        isOneToOne: true
        isSetofReturn: false
      } },
"leads_team":
{ Args: { "p_org": string,"p_team": string }; Returns: boolean
                           },
"link_issue_work_order":
{ Args: { "p_issue": string,"p_work_order": string }; Returns: undefined
                           },
"list_organization_members":
{ Args: { "p_org": string }; Returns: {
              "email": string,"first_name": string,"is_owner": boolean,"joined_at": string,"last_name": string,"role_ids": (string)[],"user_id": string
            }[]
                           },
"load_is_open":
{ Args: { "s": Database["public"]['Enums']["load_status"] }; Returns: boolean
                           },
"load_status_rank":
{ Args: { "s": Database["public"]['Enums']["load_status"] }; Returns: number
                           },
"member_permissions":
{ Args: { "p_org": string,"p_user": string }; Returns: (string)[]
                           },
"mfa_required":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"mfa_satisfied":
{ Args: { "org": string }; Returns: boolean
                           },
"mount_tire":
{ Args: { "p_asset": string,"p_kind": Database["public"]['Enums']["asset_type"],"p_miles"?: number,"p_on": string,"p_position": string,"p_tire": string }; Returns: undefined
                           },
"my_permissions":
{ Args: { "org": string }; Returns: (string)[]
                           },
"next_issue_number":
{ Args: { "p_org": string }; Returns: string
                           },
"next_load_number":
{ Args: { "p_org": string }; Returns: string
                           },
"next_work_order_number":
{ Args: { "p_org": string }; Returns: string
                           },
"org_meter_estimates":
{ Args: { "p_org": string }; Returns: {
              "asset_id": string,"asset_type": Database["public"]['Enums']["asset_type"],"base_miles": number,"base_on": string,"estimated_miles": number,"miles_since": number
            }[]
                           },
"org_today":
{ Args: { "org": string }; Returns: string
                           },
"record_load_override":
{ Args: { "p_load": string,"p_reason": string }; Returns: undefined
                           },
"record_tire_event":
{ Args: { "p_cost_cents"?: number,"p_note"?: string,"p_on": string,"p_tire": string,"p_tread"?: number,"p_type": Database["public"]['Enums']["tire_event_type"] }; Returns: undefined
                           },
"remove_tire":
{ Args: { "p_miles"?: number,"p_note"?: string,"p_on": string,"p_tire": string,"p_to": Database["public"]['Enums']["tire_status"],"p_tread"?: number }; Returns: undefined
                           },
"reopen_issue":
{ Args: { "p_issue": string }; Returns: undefined
                           },
"reset_role":
{ Args: { "p_role": string }; Returns: undefined
                           },
"resolve_issue":
{ Args: { "p_issue": string,"p_note"?: string }; Returns: undefined
                           },
"roles_permissions":
{ Args: { "p_org": string,"p_role_ids": (string)[] }; Returns: (string)[]
                           },
"rotate_tire":
{ Args: { "p_miles"?: number,"p_on": string,"p_position": string,"p_tire": string }; Returns: undefined
                           },
"save_load":
{ Args: { "p_driver_ids": (string)[],"p_load": Json,"p_stops": Json }; Returns: string
                           },
"set_driver_dispatcher":
{ Args: { "p_dispatcher": string,"p_driver": string }; Returns: undefined
                           },
"set_load_dispatcher":
{ Args: { "p_dispatcher": string,"p_load": string }; Returns: undefined
                           },
"set_member_roles":
{ Args: { "p_org": string,"p_role_ids": (string)[],"p_user": string }; Returns: undefined
                           },
"system_role_name":
{ Args: { "p_role": Database["public"]['Enums']["org_role"] }; Returns: string
                           },
"system_role_permissions":
{ Args: { "p_role": Database["public"]['Enums']["org_role"] }; Returns: (string)[]
                           },
"tire_check_date":
{ Args: { "p_on": string,"p_org": string }; Returns: undefined
                           },
"tire_for_change":
{ Args: { "p_tire": string }; Returns: {
              "asset_type": Database["public"]['Enums']["asset_type"] | null,
"brand": string,
"cost_cents": number,
"created_at": string,
"created_by": string | null,
"dot_code": string | null,
"id": string,
"model": string | null,
"notes": string | null,
"organization_id": string,
"position": string | null,
"purchased_on": string | null,
"size": string,
"status": Database["public"]['Enums']["tire_status"],
"trailer_id": string | null,
"tread_32nds": number | null,
"truck_id": string | null,
"updated_at": string,
"vendor_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "tires"
        isOneToOne: true
        isSetofReturn: false
      } },
"tire_positions":
{ Args: { "p_kind": Database["public"]['Enums']["asset_type"],"p_wide_single": boolean }; Returns: (string)[]
                           },
"try_uuid":
{ Args: { "p": string }; Returns: string
                           },
"update_role":
{ Args: { "p_description": string,"p_name": string,"p_permissions": (string)[],"p_role": string }; Returns: undefined
                           },
"void_driver_statement":
{ Args: { "p_reason": string,"p_statement": string }; Returns: undefined
                           },
"void_insurance_policy":
{ Args: { "p_policy": string,"p_reason": string }; Returns: undefined
                           },
"void_warranty":
{ Args: { "p_reason": string,"p_warranty": string }; Returns: undefined
                           },
"void_work_order":
{ Args: { "p_reason": string,"p_work_order": string }; Returns: undefined
                           }
          }
          Enums: {
            "accessorial_type": "detention"|"layover"|"lumper"|"tonu"|"stop_off"|"other"|"on_time_bonus"|"late_penalty","asset_status": "active"|"in_shop"|"out_of_service"|"sold","asset_type": "truck"|"trailer","audit_action": "insert"|"update"|"void"|"delete","cdl_class": "A"|"B"|"C","customer_status": "active"|"inactive"|"do_not_use","customer_type": "broker"|"shipper"|"both","deduction_kind": "percent_of_gross"|"fixed_weekly"|"per_mile","driver_route_type": "otr"|"regional"|"local","driver_status": "active"|"inactive"|"terminated","driver_tax_classification": "w2"|"1099","driver_type": "company"|"owner_operator"|"team","issue_priority": "low"|"medium"|"high"|"critical","issue_status": "open"|"resolved"|"dismissed","load_event_kind": "status_change"|"assignment_override"|"dispatcher_change","load_status": "planned"|"dispatched"|"at_pickup"|"in_transit"|"delivered"|"invoiced"|"paid"|"cancelled","meter_source": "manual"|"fuel"|"work_order"|"load","meter_type": "odometer"|"hubodometer"|"reefer_hours","miles_basis": "loaded"|"all","org_role": "owner"|"admin"|"fleet_director"|"fleet_manager"|"dispatcher"|"maintenance"|"accounting"|"viewer","ownership_type": "owned"|"financed"|"leased","pay_type": "per_mile"|"percent"|"flat","percent_basis": "linehaul"|"linehaul_fsc"|"total","pm_applies_to": "truck"|"trailer"|"reefer","statement_line_type": "load"|"extra"|"deduction"|"carryover","stop_type": "pickup"|"delivery","tire_event_type": "purchased"|"mounted"|"removed"|"rotated"|"tread_check"|"repaired"|"retreaded"|"scrapped","tire_status": "in_service"|"spare"|"retread"|"scrapped","trailer_type": "dry_van"|"reefer"|"flatbed"|"step_deck"|"other","work_order_line_type": "part"|"labor"|"fee","work_order_status": "open"|"closed"|"voided","work_order_type": "repair"|"preventive"|"inspection"|"breakdown"|"tire"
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
            "accessorial_type": ["detention", "layover", "lumper", "tonu", "stop_off", "other", "on_time_bonus", "late_penalty"],"asset_status": ["active", "in_shop", "out_of_service", "sold"],"asset_type": ["truck", "trailer"],"audit_action": ["insert", "update", "void", "delete"],"cdl_class": ["A", "B", "C"],"customer_status": ["active", "inactive", "do_not_use"],"customer_type": ["broker", "shipper", "both"],"deduction_kind": ["percent_of_gross", "fixed_weekly", "per_mile"],"driver_route_type": ["otr", "regional", "local"],"driver_status": ["active", "inactive", "terminated"],"driver_tax_classification": ["w2", "1099"],"driver_type": ["company", "owner_operator", "team"],"issue_priority": ["low", "medium", "high", "critical"],"issue_status": ["open", "resolved", "dismissed"],"load_event_kind": ["status_change", "assignment_override", "dispatcher_change"],"load_status": ["planned", "dispatched", "at_pickup", "in_transit", "delivered", "invoiced", "paid", "cancelled"],"meter_source": ["manual", "fuel", "work_order", "load"],"meter_type": ["odometer", "hubodometer", "reefer_hours"],"miles_basis": ["loaded", "all"],"org_role": ["owner", "admin", "fleet_director", "fleet_manager", "dispatcher", "maintenance", "accounting", "viewer"],"ownership_type": ["owned", "financed", "leased"],"pay_type": ["per_mile", "percent", "flat"],"percent_basis": ["linehaul", "linehaul_fsc", "total"],"pm_applies_to": ["truck", "trailer", "reefer"],"statement_line_type": ["load", "extra", "deduction", "carryover"],"stop_type": ["pickup", "delivery"],"tire_event_type": ["purchased", "mounted", "removed", "rotated", "tread_check", "repaired", "retreaded", "scrapped"],"tire_status": ["in_service", "spare", "retread", "scrapped"],"trailer_type": ["dry_van", "reefer", "flatbed", "step_deck", "other"],"work_order_line_type": ["part", "labor", "fee"],"work_order_status": ["open", "closed", "voided"],"work_order_type": ["repair", "preventive", "inspection", "breakdown", "tire"]
          }
        }
} as const
