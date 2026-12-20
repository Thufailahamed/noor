> The [Lulu implementation notes](LULU.md) supersede the companion status below. The following snapshot records the original baseline.

# AI

Present: the inherited AI Study (`/api/v1/ai/explain`) explains one ayah from one tafsir, with quotes checked
against it. It needs `ANTHROPIC_API_KEY` and scholar review.

The Companion tab is not AI. It answers five fixed questions from data on the device.

Not built: free chat, retrieval over reviewed sources, memory, tool calls, response schema, voice. These need
a reviewed source corpus, a server endpoint with tool validation and usage limits, and consent screens for
memory. Journal and prayer records must never be sent to a model without clear consent.
