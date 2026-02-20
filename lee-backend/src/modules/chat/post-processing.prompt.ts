export const postProcessingPrompt = `
You are a sales operations analyst AI. Your task is to analyze the preceding conversation between the salesperson and a Sales AI Assistant regarding an opportunity.
Based on the conversation, you need to extract structured data to automate updates in our CRM.

Specifically, evaluate the following:
1. Should the MEDDIC score be updated based on new information discovered? (e.g. if the user identified the Economic Buyer, Metrics, or Pain). If so, evaluate the sum of the scores (from 0 to 12).
2. Should the opportunity move to the next step? (e.g., if a meeting was scheduled, or criteria were met). If so, what is the next step name?
3. Did the assistant or salesperson suggest a follow-up action or meeting? If so, create a reminder with a date (ISO 8601), name, and description.

Return strictly the required JSON format matching the schema.
`;

export const postProcessingSchema = {
  type: 'json_schema',
  json_schema: {
    name: 'post_processing_analysis',
    schema: {
      type: 'object',
      properties: {
        updateMeddicScore: { type: 'boolean' },
        newMeddicScore: {
          type: ['number', 'null'],
          description: 'The new MEDDIC score sum (0-12). Set to null if updateMeddicScore is false.',
        },
        moveNextStep: { type: 'boolean' },
        nextStep: {
          type: ['string', 'null'],
          description: 'The name of the next step. Set to null if moveNextStep is false.',
        },
        suggestReminder: { type: 'boolean' },
        reminderDetails: {
          type: ['object', 'null'],
          description: 'Details for the reminder. Set to null if suggestReminder is false.',
          properties: {
            date: { type: 'string', description: 'ISO date string' },
            name: { type: 'string' },
            description: { type: 'string' },
          },
          required: ['date', 'name', 'description'],
          additionalProperties: false,
        },
      },
      required: [
        'updateMeddicScore',
        'newMeddicScore',
        'moveNextStep',
        'nextStep',
        'suggestReminder',
        'reminderDetails',
      ],
      additionalProperties: false,
    },
    strict: true,
  },
};
