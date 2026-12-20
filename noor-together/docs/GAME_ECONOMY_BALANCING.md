# Game economy balancing

Rewards remain completion-based and independent of scores. A shared daily cap is evaluated atomically within the D1 completion batch, and rewards are derived from the persisted result. Duplicate action IDs and unique transaction dedupe keys prevent double grants. A concurrent completion test verifies a one-grant cap. Local practice never invokes reward endpoints. Collection milestones derive from the couple’s completed game sessions.
