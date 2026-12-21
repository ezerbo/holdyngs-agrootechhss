-- Indexes behind the paginated list endpoints, matching their fixed sort orders.

-- GET /api/analyses: a customer's analyses, requested_at DESC, id DESC.
CREATE INDEX idx_analysis_user_requested_id ON analysis (user_id, requested_at DESC, id DESC);

-- GET /api/admin/customers: role = CUSTOMER, created_at DESC.
CREATE INDEX idx_user_role_created ON app_user (role, created_at DESC);
