import { pgTable, text, jsonb, primaryKey, integer, date, index, boolean, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
export const weddingPrograms = pgTable('wedding_programs', {
  workspace: text('workspace').notNull(),
  weddingId: text('wedding_id').notNull(),
  days: jsonb('days').$type<Array<{id: string; title: string; date: string; venue: string}>>().notNull(),
}, table => [primaryKey({ columns: [table.workspace, table.weddingId] })]);

export const companyExpenses = pgTable('company_expenses', {
  workspace: text('workspace').notNull(),
  id: text('id').notNull(),
  date: date('date').notNull(),
  category: text('category').notNull(),
  detail: text('detail').notNull(),
  amount: integer('amount').notNull(),
  paymentMethod: text('payment_method').notNull().default('Non précisé'),
  description: text('description').notNull().default(''),
  receipt: text('receipt').notNull().default(''),
  // Paiements de paie : salaire mensuel (un seul par employé et par mois) ou prime de travail.
  employeeId: text('employee_id'),
  payPeriod: text('pay_period'),
  payKind: text('pay_kind'),
}, table => [primaryKey({ columns: [table.workspace, table.id] }), uniqueIndex('company_expenses_salary_once_idx').on(table.workspace, table.employeeId, table.payPeriod).where(sql`pay_kind = 'salary'`)]);

export const employees = pgTable('employees', {
  workspace: text('workspace').notNull(), id: text('id').notNull(),
  name: text('name').notNull(), role: text('role').notNull().default(''),
  phone: text('phone').notNull().default(''),
  salary: integer('salary').notNull(),
  startDate: date('start_date').notNull(),
  active: boolean('active').notNull().default(true),
}, t => [primaryKey({columns:[t.workspace,t.id]})]);

export const financeWorkspaces = pgTable('finance_workspaces', {
  workspace: text('workspace').primaryKey(),
  revision: integer('revision').notNull().default(0),
});
export const weddingRecords = pgTable('wedding_records', {
  workspace: text('workspace').notNull(), id: text('id').notNull(),
  data: jsonb('data').notNull(),
}, t => [primaryKey({columns:[t.workspace,t.id]})]);
export const financeMovements = pgTable('finance_movements', {
  workspace: text('workspace').notNull(), id: text('id').notNull(),
  account: text('account').notNull(), kind: text('kind').notNull(),
  amount: integer('amount').notNull(), date: date('date').notNull(),
  description: text('description').notNull(), weddingId: text('wedding_id'),
}, t => [primaryKey({columns:[t.workspace,t.id]})]);
export const savingsGoals = pgTable('savings_goals', {
  workspace: text('workspace').notNull(), account: text('account').notNull(),
  amount: integer('amount').notNull(),
}, t => [primaryKey({columns:[t.workspace,t.account]})]);
export const financeAudit = pgTable('finance_audit', {
  workspace: text('workspace').notNull(), id: text('id').notNull(),
  date: text('date').notNull(), action: text('action').notNull(),
  data: jsonb('data').notNull(),
  // Compte (email) à l'origine de l'opération ; vide pour les anciennes entrées.
  actor: text('actor').default('').notNull(),
}, t => [primaryKey({columns:[t.workspace,t.id]}), index('finance_audit_workspace_date_idx').on(t.workspace,t.date.desc(),t.id)]);

// Factures et proformas : liées à une prestation (mariage, événement ou shooting).
// Les montants sont recalculés par le serveur à partir des lignes ; le détail éditable reste en JSON.
export const invoices = pgTable('invoices', {
  workspace: text('workspace').notNull(), id: text('id').notNull(),
  weddingId: text('wedding_id').notNull(),
  kind: text('kind').notNull(),
  number: text('number').notNull(),
  issueDate: date('issue_date').notNull(),
  dueDate: date('due_date'),
  status: text('status').notNull(),
  client: text('client').notNull(),
  total: integer('total').notNull(),
  paid: integer('paid').notNull().default(0),
  data: jsonb('data').notNull(),
  sourceId: text('source_id'),
}, t => [primaryKey({columns:[t.workspace,t.id]}), uniqueIndex('invoices_number_idx').on(t.workspace,t.number), index('invoices_wedding_idx').on(t.workspace,t.weddingId)]);

// Inventaire du matériel : la valeur actuelle alimente l'indicateur « Valeur du matériel ».
export const equipment = pgTable('equipment', {
  workspace: text('workspace').notNull(), id: text('id').notNull(),
  name: text('name').notNull(), category: text('category').notNull().default(''),
  serial: text('serial').notNull().default(''),
  purchaseDate: date('purchase_date'),
  purchasePrice: integer('purchase_price').notNull().default(0),
  currentValue: integer('current_value').notNull(),
  status: text('status').notNull().default('En service'),
  notes: text('notes').notNull().default(''),
}, t => [primaryKey({columns:[t.workspace,t.id]})]);

// Coordonnées imprimées sur les factures (nom, téléphone, NIU…).
export const billingSettings = pgTable('billing_settings', {
  workspace: text('workspace').primaryKey(),
  data: jsonb('data').notNull(),
});

// Répertoire des prestataires : nom et numéro de chaque prestataire, réutilisables d'une prestation à l'autre.
export const vendorContacts = pgTable('vendor_contacts', {
  workspace: text('workspace').notNull(), id: text('id').notNull(),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  role: text('role').notNull().default(''),
  notes: text('notes').notNull().default(''),
}, t => [primaryKey({columns:[t.workspace,t.id]}), uniqueIndex('vendor_contacts_name_idx').on(t.workspace, sql`lower(${t.name})`)]);

// Dettes et argent dehors : ce que l'entreprise doit (owed) et l'argent prêté ou avancé à d'autres (lent).
// Les remboursements sont enregistrés un par un dans « payments » ; le reste dû est recalculé par le serveur.
export const debts = pgTable('debts', {
  workspace: text('workspace').notNull(), id: text('id').notNull(),
  direction: text('direction').notNull(),
  person: text('person').notNull(),
  phone: text('phone').notNull().default(''),
  reason: text('reason').notNull().default(''),
  amount: integer('amount').notNull(),
  date: date('date').notNull(),
  dueDate: date('due_date'),
  notes: text('notes').notNull().default(''),
  payments: jsonb('payments').$type<Array<{id: string; date: string; amount: number; note: string}>>().notNull().default(sql`'[]'::jsonb`),
}, t => [primaryKey({columns:[t.workspace,t.id]}), index('debts_workspace_direction_idx').on(t.workspace,t.direction)]);

// Reçus de paiement remis aux prestataires (photographes, vidéastes… payés pour une prestation).
export const vendorReceipts = pgTable('vendor_receipts', {
  workspace: text('workspace').notNull(), id: text('id').notNull(),
  number: text('number').notNull(),
  date: date('date').notNull(),
  person: text('person').notNull(),
  phone: text('phone').notNull().default(''),
  role: text('role').notNull().default(''),
  amount: integer('amount').notNull(),
  paymentMethod: text('payment_method').notNull().default(''),
  purpose: text('purpose').notNull().default(''),
  weddingId: text('wedding_id'),
  notes: text('notes').notNull().default(''),
}, t => [primaryKey({columns:[t.workspace,t.id]}), index('vendor_receipts_workspace_date_idx').on(t.workspace,t.date)]);
// Comptes autorisés sur un espace de gestion. Le rôle « gerant » voit et gère tout ;
// le rôle « assistant » gère les prestations, l'équipe et les tâches, sans les finances.
export const workspaceMembers = pgTable('workspace_members', {
  email: text('email').primaryKey(),
  workspace: text('workspace').notNull(),
  role: text('role').notNull(),
  name: text('name').default('').notNull(),
  addedAt: text('added_at').notNull(),
}, t => [index('workspace_members_workspace_idx').on(t.workspace)]);
