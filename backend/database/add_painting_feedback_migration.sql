-- Create school_painting_feedback table to track feedback & rules agreement emails and responses
CREATE TABLE IF NOT EXISTS school_painting_feedback (
  id SERIAL PRIMARY KEY,
  request_id INTEGER NOT NULL UNIQUE REFERENCES school_access_requests(id) ON DELETE CASCADE,
  token VARCHAR(128) NOT NULL UNIQUE,
  email_sent_at TIMESTAMP,
  email_sent_count INTEGER NOT NULL DEFAULT 0,
  last_sent_to JSONB DEFAULT '[]'::jsonb,
  overall_experience VARCHAR(50),
  rules_clarity VARCHAR(50),
  foundation_support VARCHAR(50),
  participate_again VARCHAR(50),
  testimonial TEXT,
  rules_agreed BOOLEAN NOT NULL DEFAULT false,
  submitted_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_painting_feedback_token ON school_painting_feedback(token);
CREATE INDEX IF NOT EXISTS idx_painting_feedback_request_id ON school_painting_feedback(request_id);
