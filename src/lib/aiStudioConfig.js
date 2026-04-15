export const IDEA_GENERATOR_PROMPT = 'Generate 10 fresh creator-business ideas that combine music, content, digital products, and community. For each idea include the audience, value proposition, monetization path, and fastest test to validate it.';

export const BUSINESS_PLAN_STARTER_PROMPT = 'Create a creator business plan with an executive summary, target audience, offers, revenue model, go-to-market strategy, operating system, first 90-day milestones, and key risks.';

export const BUSINESS_PLAN_STAGES = ['draft', 'validated', 'launching', 'growth', 'operations'];

export const AI_CONTEXTS = [
  { value: 'music', icon: '\u266B', label: 'Music Production', desc: 'Lyrics, melodies, arrangement, mixing tips' },
  { value: 'branding', icon: '\u25C6', label: 'Branding', desc: 'Names, taglines, palettes, brand voice' },
  { value: 'social', icon: '\u2302', label: 'Social Media', desc: 'Captions, hashtags, content plans' },
  { value: 'marketing', icon: '\u2197', label: 'Marketing', desc: 'Release strategy, pitching, press kits' },
  { value: 'ideas', icon: '\u2605', label: 'Idea Generator', desc: 'Monetizable offers, experiments, and creator bets' },
  { value: 'business', icon: '\u2699', label: 'Business Plans', desc: 'Generate and refine your business operating plan' }
];

export const AI_QUICK_PROMPTS = {
  music: [
    'Write a catchy hook for a trap beat about ambition and late nights',
    'Suggest a chord progression for a chill lo-fi track in C minor',
    'Give me 5 song title ideas for an R&B EP about personal growth',
    'How should I structure a verse-chorus-bridge for a pop ballad?'
  ],
  branding: [
    'Create a dark color palette for an underground hip-hop artist',
    'Write brand voice guidelines for a genre-blending producer',
    'Suggest 5 artist name ideas that feel futuristic and bold',
    'What fonts pair well with a minimal, modern music brand?'
  ],
  social: [
    'Write 3 Instagram captions for dropping a new single',
    'Create a 7-day TikTok content plan for a music producer',
    'What are the best hashtags for indie music promotion in 2026?',
    'How do I build anticipation for a release on social media?'
  ],
  marketing: [
    'Create a 30-day release rollout strategy for a debut single',
    'Write a press kit bio for an emerging hip-hop artist',
    'How do I pitch my song to Spotify editorial playlists?',
    'What should I include in an electronic press kit (EPK)?'
  ],
  ideas: [
    IDEA_GENERATOR_PROMPT,
    'Generate 12 content franchise ideas that can turn into products, services, or memberships for a creator brand.',
    'Give me 8 low-cost experiments to validate my next creative offer in 30 days.',
    'What five recurring revenue ideas fit a small creator team with strong music, brand, and content skills?'
  ],
  business: [
    BUSINESS_PLAN_STARTER_PROMPT,
    'Turn my creator brand into a one-page business plan with offers, audience, channels, and a 90-day roadmap.',
    'Audit this business plan for gaps in revenue, operations, and execution risk.',
    'Create a business plan update for the next quarter based on audience growth, offers, and partnerships.'
  ]
};

export function buildBusinessPlanPrompt(plan) {
  return [
    'Update and expand this creator business plan.',
    `Title: ${plan.title || 'Untitled Plan'}`,
    `Stage: ${plan.stage || 'draft'}`,
    `Executive Summary: ${plan.executiveSummary || 'N/A'}`,
    `Target Audience: ${plan.targetAudience || 'N/A'}`,
    `Revenue Model: ${plan.revenueModel || 'N/A'}`,
    `Growth Strategy: ${plan.growthStrategy || 'N/A'}`,
    `Operations Plan: ${plan.operationsPlan || 'N/A'}`,
    `Milestone Plan: ${plan.milestonePlan || 'N/A'}`,
    `Notes: ${plan.notes || 'N/A'}`,
    'Return a refined, execution-ready version with the most important next moves.'
  ].join('\n');
}
