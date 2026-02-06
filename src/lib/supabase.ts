import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://suagbtldabbgjshxvmbf.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN1YWdidGxkYWJiZ2pzaHh2bWJmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjkzODI1MjUsImV4cCI6MjA4NDk1ODUyNX0.3gM9jykhGo2vE6FhW8PM-AlU-_1rxtHpl-lWYvLmL9I';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type UserRole = 'admin' | 'leader' | 'member';
export type UserStatus = 'active' | 'inactive' | 'pending';
export type AccountStatus = 'active' | 'on_hold' | 'suspended';
export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskStatus = 'open' | 'in_progress' | 'pending_approval' | 'completed' | 'rejected';
export type CustomerStatus = 'lead' | 'contacted' | 'interested' | 'customer' | 'inactive';
export type CustomerType = 'buyer' | 'leader';

export interface Profile {
  id: string;
  email: string;
  phone?: string;
  name: string;
  avatar_url?: string;
  role: UserRole;
  upline_id?: string;
  level: number;
  status: UserStatus;
  visibility_depth: number;
  settings: Record<string, unknown>;
  subscription_plan?: string;
  subscription_status?: string;
  subscription_started_at?: string;
  subscription_ends_at?: string;
  stripe_customer_id?: string;
  can_import_export?: boolean;
  account_status?: AccountStatus;
  deleted_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  creator_id: string;
  assignee_id: string;
  customer_id?: string;
  due_date?: string;
  priority: TaskPriority;
  status: TaskStatus;
  template_id?: string;
  parent_task_id?: string;
  recurrence?: Record<string, unknown>;
  attachments: unknown[];
  approval_notes?: string;
  approved_by?: string;
  approved_at?: string;
  created_at: string;
  updated_at: string;
  creator_name?: string;
  assignee_name?: string;
  customer_name?: string;
}

export interface ContactItem {
  value: string;
  label: 'home' | 'work' | 'mobile' | 'other' | 'custom';
  custom_label?: string;
}

export interface AddressItem {
  street?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  label: 'home' | 'office' | 'other' | 'custom';
  custom_label?: string;
}

export interface Customer {
  id: string;
  first_name: string;
  last_name?: string;
  email?: string;
  phone?: string;
  address?: string;
  emails: ContactItem[];
  phones: ContactItem[];
  addresses: AddressItem[];
  owner_id: string;
  status: CustomerStatus;
  customer_type: CustomerType;
  tags?: string[];
  notes: { date: string; note: string; user_id: string }[];
  source?: string;
  interest_level?: string;
  preferred_contact?: string;
  industry?: string;
  follow_up_frequency?: string;
  is_shared: boolean;
  created_at: string;
  updated_at: string;
  owner_name?: string;
}

export interface DropdownOption {
  id: string;
  field_name: string;
  label: string;
  position: number;
  is_active: boolean;
  created_at: string;
}

export interface TaskTemplate {
  id: string;
  name: string;
  description?: string;
  tasks: { title: string; description: string }[];
  category?: string;
  created_by?: string;
  is_active: boolean;
  created_at: string;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  message_type: string;
  read_at?: string;
  created_at: string;
  sender_name?: string;
}

export interface Announcement {
  id: string;
  sender_id: string;
  title: string;
  content: string;
  segment: Record<string, unknown>;
  created_at: string;
  sender_name?: string;
}

export interface Content {
  id: string;
  title: string;
  description?: string;
  content_type: string;
  url?: string;
  file_path?: string;
  category?: string;
  version: number;
  view_count: number;
  created_by: string;
  created_at: string;
  is_favorited?: boolean;
}

export interface AuditLog {
  id: string;
  user_id?: string;
  action: string;
  entity_type?: string;
  entity_id?: string;
  details: Record<string, unknown>;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
  user_name?: string;
}

export interface SystemSetting {
  key: string;
  value: Record<string, unknown>;
  updated_by?: string;
  updated_at: string;
}

export interface SavedFilter {
  id: string;
  user_id: string;
  name: string;
  filters: {
    search?: string;
    status?: string;
    type?: string;
    owner?: string;
  };
  is_default: boolean;
  created_at: string;
}

export interface EmailTemplate {
  id: string;
  user_id?: string;
  name: string;
  subject: string;
  body: string;
  is_shared: boolean;
  created_at: string;
}

export interface CustomerReminder {
  id: string;
  customer_id: string;
  user_id: string;
  title: string;
  description?: string;
  remind_at: string;
  is_completed: boolean;
  created_at: string;
}
