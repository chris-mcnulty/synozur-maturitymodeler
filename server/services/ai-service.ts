import { z } from 'zod';
import crypto from 'crypto';
import { eq, and, gt, or, isNull } from 'drizzle-orm';
import type { Assessment, Model, Dimension, User } from '@shared/schema';
import { db } from '../db';
import * as schema from '@shared/schema';
import { aiGeneratedContent, knowledgeDocuments } from '@shared/schema';
import { DocumentExtractionService } from './document-extraction';
import { aggregateTypeInsights } from './scoring';
import { providerRegistry } from './ai-providers/registry';
import type { AICallOptions } from './ai-providers/types';

// Both the API and service caches must change when summary instructions or
// personalization cache semantics change.
export const SUMMARY_PROMPT_VERSION = 'role-accuracy-v4';

export function summaryCacheKey(type: string, context: Record<string, any>): string {
  // JSON.stringify's array replacer filters nested object keys too. Sort
  // recursively instead so a changed job title cannot hit another user's cache.
  const canonicalize = (value: any): any =>
    Array.isArray(value) ? value.map(canonicalize)
      : value instanceof Date ? value.toISOString()
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalize(value[key])]))
        : value;
  return crypto.createHash('sha256')
    .update(`${type}:${JSON.stringify(canonicalize(context))}`)
    .digest('hex');
}

function profileContext(userContext?: { jobTitle?: string; industry?: string; companySize?: string }): string {
  if (!userContext) return 'No personal profile supplied.';
  const title = userContext.jobTitle && userContext.jobTitle.trim().toLowerCase() !== 'other'
    ? userContext.jobTitle.trim()
    : 'Not specified';
  return `Verified profile facts: Job title: "${title}". Organization industry/sector: "${userContext.industry || 'Not specified'}". Company size: "${userContext.companySize || 'Not specified'}".
PERSONALIZATION ACCURACY: The job title is the only evidence of this person's role. The industry is the organization's sector, NOT the person's department or specialization. Never invent, expand, substitute, or combine a job title with an industry to form a new role. If the title is broad or not specified, address the reader as "you" instead of guessing their responsibilities or naming a more specific role. Only mention an industry when relevant, and keep it separate from the job title. Assessment results do not establish a profession.`;
}

// AI Playbook grounding for AI Maturity Assessment model
// REMOVED: Baked-in grounding content - now using only user-uploaded knowledge base documents
const AI_PLAYBOOK_GROUNDING = ``; // Empty - knowledge base documents only

/* HISTORICAL REFERENCE - REMOVED BAKED-IN CONTENT:
const AI_PLAYBOOK_GROUNDING = `
SYNOZUR AI MATURITY INSIGHTS - Leading AI Playbooks Analysis

Key Strategic Themes from 16 Leading AI Playbooks:

1. HOLISTIC AI MATURITY DRIVES PERFORMANCE
- Only 12% of companies achieve high AI maturity ("AI Achievers")
- AI Achievers enjoy 50% higher revenue growth than peers
- Success requires integration across strategy, tech, talent, and culture
- Embed AI broadly and intentionally for outsized gains

2. PEOPLE AND CULTURE ARE PIVOTAL
- 70% of AI success depends on people and processes, not algorithms
- Foster AI-ready culture through training, upskilling, agile teams
- Strong executive sponsorship is critical
- Treat AI as human capital transformation, not just technology deployment

3. CLOUD & SCALE AS AI ENABLERS
- Robust cloud infrastructure and security are essential for AI at scale
- 8-step journey: strategy → skills, grounded in cloud adoption
- Invest in scalable platforms and cyber defense as foundations

4. RESPONSIBLE AI AND RISK MANAGEMENT
- Responsible/secure AI is non-negotiable across all playbooks
- Address data poisoning, model theft, ethical governance
- Build trust and resilience through ethical AI practices

COMPANY-SPECIFIC INSIGHTS:

ACCENTURE - The Art of AI Maturity:
- AI Achievers (12%) use AI as strategic lever for transformation
- Holistic approach: technology + strategy + C-suite sponsorship + culture
- Nearly double the AI maturity scores and significantly higher revenue growth

AMAZON - AI/ML/GenAI Cloud Adoption:
- Work backward from business outcomes
- Build foundations: data governance, flexible cloud, mature MLOps
- Treat AI as long-term capability, not disconnected pilots

BAIN - Winning with AI:
- AI as foundational innovation platform, not standalone tool
- Integrate humans "in the loop" with AI
- Focus on few core initiatives delivering real business value

BCG - Leader's Guide to Transformation:
- Only 1 in 4 companies realizes real AI value at scale
- 10/20/70 rule: 10% algorithms, 20% tech/data, 70% people/culture
- Leaders report 50% higher revenue growth, 60% greater shareholder return

BOOZ ALLEN - Securing AI:
- AI security must be embedded throughout lifecycle
- Critical risks: data poisoning, model manipulation, adversarial attacks
- Secure AI deployment emerging as key market differentiator

DELOITTE - AI Transformation:
- ~80% of organizations plan to boost AI spending
- AI needs to be "built in, not bolted on"
- Focus on "agentic AI" - autonomous, reasoning systems

GOOGLE - AI Adoption Framework:
- Six themes: Learn, Lead, Access, Scale, Secure, Automate
- Move from tactical experiments to strategic transformation
- Methodically strengthen each dimension for acceleration

IBM - CEO's Guide to GenAI:
- GenAI is "game-changer" requiring CEO-level strategy
- Drive application modernization and workforce training
- Ensure trustworthy AI with fairness and transparency

MCKINSEY - Executive's AI Playbook:
- Three parts: Value & Assess, Execute, Beware
- Quantify and prioritize opportunities
- Avoid top 10 failure signs

MICROSOFT - CIO's Guide:
- CIOs shifting from IT enabler to strategic AI leader
- 83% expect GenAI budget growth
- Become ethical stewards and change agents

PWC - Agentic AI:
- Multi-agent systems for complex workflow automation
- 73% of Middle East CEOs expect GenAI to reshape value creation
- Early adopters seeing dramatic cost reduction and agility

AI MATURITY MODEL (5 Levels):

1. FOUNDATIONAL (Maturity 20-30):
- Pilot AI projects, limited business impact
- Focus: Basic infrastructure, data quality, education

2. DEVELOPING (Maturity 30-40):
- Targeted AI applications in 1-2 functions
- Focus: Skills development, cross-functional alignment

3. PROFICIENT (Maturity 40-50):
- AI embedded in core operations
- Focus: Scaling capabilities, change management

4. ADVANCED (Maturity 50-60):
- AI drives major decisions and innovation
- Focus: Enterprise platforms, responsible AI

5. FRONTIER (Maturity 60+):
- AI-first culture, business model reinvention
- Focus: Human-AI orchestration, ecosystem leadership

TRANSFORMATION ROADMAP PRIORITIES:
- Start with clear vision and business outcomes
- Build foundations: data, cloud, security
- Scale use cases with governance
- Empower talent and foster culture
- Continuously learn and adapt
`;
*/

// Types for AI service
export interface GenerateOptions {
  outputFormat?: 'json' | 'text';
  temperature?: number;
  maxTokens?: number;
}

export interface RecommendationContext {
  assessment: Assessment;
  model: Model;
  dimensions: Dimension[];
  user?: User;
  scores: Record<string, number>;
}

export interface GeneratedRecommendation {
  priority: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  expectedOutcome: string;
  resources: {
    title: string;
    url: string;
    source: 'synozur' | 'external';
  }[];
}

export interface InterpretationRequest {
  modelId: string;
  dimensionId?: string;
  maturityLevel: number;
  industryContext?: string;
  companySize?: string;
}

// Response schemas for structured output
const recommendationSchema = z.object({
  recommendations: z.array(z.object({
    priority: z.enum(['high', 'medium', 'low']),
    title: z.string(),
    description: z.string(),
    expectedOutcome: z.string(),
    resources: z.array(z.object({
      title: z.string(),
      url: z.string(),
      source: z.enum(['synozur', 'external'])
    }))
  }))
});

const interpretationSchema = z.object({
  interpretation: z.string(),
  keyInsights: z.array(z.string()),
  improvementPath: z.string(),
  industryBenchmark: z.string().optional()
});

const resourceSuggestionSchema = z.object({
  resources: z.array(z.object({
    title: z.string(),
    description: z.string(),
    url: z.string(),
    type: z.enum(['article', 'guide', 'video', 'tool', 'whitepaper']),
    relevanceScore: z.number().min(0).max(1),
    source: z.enum(['synozur', 'external'])
  }))
});

class AIService {
  private readonly cacheExpirationDays = 90; // Cache AI summaries for 90 days

  // Generate cache key from context
  private generateCacheKey(type: string, context: Record<string, any>): string {
    return summaryCacheKey(type, context);
  }

  // Check if cached content exists and is valid
  private async getCachedContent(type: string, context: Record<string, any>): Promise<string | null> {
    try {
      const cacheKey = this.generateCacheKey(type, context);
      const now = new Date();
      
      const cached = await db
        .select()
        .from(aiGeneratedContent)
        .where(
          and(
            eq(aiGeneratedContent.contextHash, cacheKey),
            eq(aiGeneratedContent.type, type),
            gt(aiGeneratedContent.expiresAt, now)
          )
        )
        .limit(1);
      
      if (cached.length > 0 && cached[0].content) {
        console.log(`Cache hit for ${type}:`, cacheKey);
        return (cached[0].content as any).text || null;
      }
      
      console.log(`Cache miss for ${type}:`, cacheKey);
      return null;
    } catch (error) {
      console.error('Error checking cache:', error);
      return null;
    }
  }

  // Save content to cache
  private async saveToCache(type: string, context: Record<string, any>, content: string, replace = false): Promise<void> {
    try {
      const cacheKey = this.generateCacheKey(type, context);
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + this.cacheExpirationDays);
      if (replace) {
        await db.delete(aiGeneratedContent).where(and(
          eq(aiGeneratedContent.contextHash, cacheKey),
          eq(aiGeneratedContent.type, type)
        ));
      }
      
      await db.insert(aiGeneratedContent).values({
        type,
        contextHash: cacheKey,
        content: { text: content },
        metadata: { context, generatedAt: new Date().toISOString() },
        expiresAt
      }).onConflictDoNothing();
      
      console.log(`Saved to cache ${type}:`, cacheKey);
    } catch (error) {
      console.error('Error saving to cache:', error);
      // Non-critical error, continue without caching
    }
  }

  // Generate a hash representing the current knowledge base version for cache invalidation
  private async getKnowledgeVersionHash(modelId?: string): Promise<string> {
    try {
      // Fetch document metadata (id + uploadedAt) for version fingerprint
      let documentsQuery = db.select({
        id: knowledgeDocuments.id,
        uploadedAt: knowledgeDocuments.uploadedAt
      }).from(knowledgeDocuments);
      
      if (modelId) {
        // Get both company-wide and model-specific documents
        documentsQuery = documentsQuery.where(
          or(
            eq(knowledgeDocuments.scope, 'company-wide'),
            and(
              eq(knowledgeDocuments.scope, 'model-specific'),
              eq(knowledgeDocuments.modelId, modelId)
            )
          )
        ) as any;
      } else {
        // Only get company-wide documents
        documentsQuery = documentsQuery.where(
          eq(knowledgeDocuments.scope, 'company-wide')
        ) as any;
      }
      
      const docs = await documentsQuery;
      
      // Create a stable fingerprint from document IDs and timestamps
      const fingerprint = docs
        .sort((a, b) => a.id.localeCompare(b.id)) // Ensure stable ordering
        .map(doc => `${doc.id}:${doc.uploadedAt.toISOString()}`)
        .join('|');
      
      // Return hash of fingerprint
      return crypto.createHash('sha256').update(fingerprint).digest('hex').substring(0, 16);
    } catch (error) {
      console.error('Error generating knowledge version hash:', error);
      return 'default'; // Fallback to ensure caching still works
    }
  }

  // Fetch and extract knowledge documents for grounding AI responses
  private async getKnowledgeContext(modelId?: string): Promise<string> {
    try {
      const documentExtractor = new DocumentExtractionService();
      
      // Fetch relevant knowledge documents
      let documentsQuery = db.select().from(knowledgeDocuments);
      
      if (modelId) {
        // Get both company-wide and model-specific documents
        documentsQuery = documentsQuery.where(
          or(
            eq(knowledgeDocuments.scope, 'company-wide'),
            and(
              eq(knowledgeDocuments.scope, 'model-specific'),
              eq(knowledgeDocuments.modelId, modelId)
            )
          )
        ) as any;
      } else {
        // Only get company-wide documents
        documentsQuery = documentsQuery.where(
          eq(knowledgeDocuments.scope, 'company-wide')
        ) as any;
      }
      
      const docs = await documentsQuery;
      
      if (docs.length === 0) {
        return ''; // No knowledge documents available - AI will respond without grounding
      }
      
      // Extract text from all documents
      const extractedTexts = await Promise.all(
        docs.map(async (doc) => {
          try {
            const text = await documentExtractor.extractTextFromDocument(doc.fileUrl, doc.fileType);
            return `## ${doc.name}\n${text}\n`;
          } catch (error) {
            console.error(`Failed to extract text from ${doc.name}:`, error);
            return `## ${doc.name}\n[Text extraction failed]\n`;
          }
        })
      );
      
      // Use only user-uploaded knowledge documents (no baked-in grounding)
      const knowledgeContext = `# KNOWLEDGE BASE\n\n${extractedTexts.join('\n')}`;
      
      return knowledgeContext;
    } catch (error) {
      console.error('Error fetching knowledge context:', error);
      return ''; // Return empty on error - AI will respond without grounding
    }
  }

  // Generate personalized recommendations based on assessment results
  
  // Generate a comprehensive maturity summary across dimensions
  async generateMaturitySummary(
    overallScore: number,
    dimensionScores: Record<string, { score: number; label: string }>,
    modelName: string,
    userContext?: { industry?: string; companySize?: string; jobTitle?: string },
    maxScore: number = 500,
    hideScoreAndNarratives: boolean = false,
    assessmentMode?: string,
    archetypeLabel?: string,
    refresh = false
  ): Promise<string> {
    // Get model ID and class to fetch knowledge version and determine audience type
    let modelId: string | undefined;
    let modelClass: string = 'organizational'; // Default to organizational
    try {
      const models = await db.select().from(schema.models).where(eq(schema.models.name, modelName)).limit(1);
      modelId = models[0]?.id;
      modelClass = models[0]?.modelClass || 'organizational';
    } catch (error) {
      console.error('Error fetching modelId for knowledge context:', error);
    }
    
    // Determine subject language based on model class
    const isIndividual = modelClass === 'individual';
    const subjectTerm = isIndividual ? 'You demonstrate' : 'Your organization demonstrates';
    const subjectPossessive = isIndividual ? 'your' : "your organization's";
    const subjectNoun = isIndividual ? 'you' : 'your organization';

    // Get knowledge version hash for cache invalidation
    const knowledgeVersion = await this.getKnowledgeVersionHash(modelId);

    // Create cache context including knowledge version
    const cacheContext = {
      promptVersion: SUMMARY_PROMPT_VERSION,
      overallScore,
      dimensionScores,
      modelName,
      userContext: userContext || {},
      knowledgeVersion,
      maxScore,
      hideScoreAndNarratives,
      assessmentMode,
      archetypeLabel,
    };
    
    // Check cache first
    const cached = refresh ? null : await this.getCachedContent('maturity_summary', cacheContext);
    if (cached) {
      return cached;
    }
    
    try {
      // Sort dimensions by score for highlighting strengths and opportunities
      // Filter out any dimensions with missing labels to prevent "undefined" in summaries
      const validDimensions = Object.entries(dimensionScores)
        .filter(([, dim]) => dim && dim.label && dim.label.trim() !== '')
        .sort(([, a], [, b]) => b.score - a.score);
      
      // Determine performance level based on percentage of max score
      const scorePercent = (overallScore / maxScore) * 100;
      const performanceLevel = scorePercent >= 80 ? 'advanced' : scorePercent >= 60 ? 'developing' : 'emerging';
      
      // Ensure we have at least 2 dimensions to work with
      if (validDimensions.length < 2) {
        console.warn('Insufficient dimension data for AI summary:', { dimensionScores, validCount: validDimensions.length });
        // Return a generic summary if we don't have enough dimension data
        return `${subjectTerm} ${performanceLevel} maturity at ${overallScore}/${maxScore}.

Your assessment shows areas of strength and opportunities for growth. The Synozur Alliance LLC is here to help you find your North Star and make the desirable achievable.`;
      }
      
      // For 100-point scale models, dimension scores are also 0-100
      const dimensionMax = maxScore <= 100 ? 100 : maxScore;
      
      const topStrengths = validDimensions.slice(0, 2)
        .map(([, dim]) => hideScoreAndNarratives ? dim.label : `${dim.label} (${dim.score}/${dimensionMax})`);
      
      const opportunities = validDimensions.slice(-2)
        .map(([, dim]) => hideScoreAndNarratives ? dim.label : `${dim.label} (${dim.score}/${dimensionMax})`);

      // Fetch knowledge context from uploaded documents (modelId already retrieved above)
      const knowledgeContext = await this.getKnowledgeContext(modelId);

      // Personal-skills models are 0–100 individual assessments, not the
      // organization's 500-point transformation maturity framework.
      if (assessmentMode === 'mean_answer_values') {
        const verifiedTitle = userContext?.jobTitle?.trim();
        const titleInstruction = verifiedTitle && verifiedTitle.toLowerCase() !== 'other'
          ? `In the opening paragraph, explicitly include the exact current job title ${JSON.stringify(verifiedTitle)} once. Do not substitute a different title or infer responsibilities from it.`
          : 'No verified job title was supplied. Do not invent or mention a job title.';
        const prompt = `You are writing a short, supportive personal-skills assessment summary for ${modelName}.
${knowledgeContext ? `Relevant model knowledge:\n${knowledgeContext}\n` : ''}
${profileContext(userContext)}

The respondent's result is "${archetypeLabel || 'Not specified'}" with an overall score of ${overallScore} out of ${maxScore}.
Dimension scores (each out of ${dimensionMax}):
${validDimensions.map(([, dim]) => `- ${dim.label}: ${dim.score}`).join('\n')}

${titleInstruction}
Explicitly state the overall personal-skills score as "${overallScore} out of ${maxScore}" in the opening paragraph.

Write 2–3 concise paragraphs addressed directly to "you". Explain what the named result and scores suggest, identify a genuine strength and one practical area to develop using the dimension labels, and suggest a small next step. Use the current job title only if supplied, exactly as a verified title; do not infer duties from it or from the organization's industry. Do not invent training completion, permissions, tools, or specific work responsibilities. Do not call this a 500-point organizational maturity assessment, and do not use business transformation or generic executive-roadmap language. Do not overstate what self-reported answers can prove.`;
        const completion = await this.callProvider(prompt, false);
        if (!completion) throw new Error('Failed to generate personal-skills summary');
        const summary = completion.trim();
        await this.saveToCache('maturity_summary', cacheContext, summary, refresh);
        return summary;
      }

      // ── Type / propensity assessments ──────────────────────────────────────
      // These use a voting mechanic (no numeric score). Build an archetype-
      // focused narrative instead of the scored maturity prompt.
      if (assessmentMode === 'type') {
        const archetype = archetypeLabel || validDimensions[0]?.[1]?.label || 'Unknown';
        const tallyLines = validDimensions
          .map(([, dim]) => `• ${dim.label}: ${dim.score} vote(s)`)
          .join('\n');

        const typePrompt = `You are a transformation expert from The Synozur Alliance LLC. Write a personalized reflection for someone who has just completed the ${modelName}.
${knowledgeContext ? `\n${knowledgeContext}\n` : ''}
${profileContext(userContext)}

Their dominant archetype is: ${archetype}

How their responses distributed across all archetypes:
${tallyLines}

Write 3–4 flowing paragraphs that:
1. Open by naming and celebrating their ${archetype} identity — what it reveals about how they think and lead
2. Draw on the knowledge base above to describe the hallmark strengths, traits, and natural tendencies of this archetype
3. Highlight the growth edge or blind spots this archetype commonly faces, with a concrete suggestion or two
4. Close with an inspiring, forward-looking message about how Synozur can help them channel this identity for real transformation

CRITICAL RULES:
- Do NOT mention numeric scores, vote counts, percentages, or "scored X out of Y" — this is an archetype quiz, not a scored test
- Do NOT say they "performed at" any level or imply a better/worse outcome
- Write directly to the person using "you" and "your"
- Focus on the meaning of being a ${archetype}, not comparison to others`;

        const completion = await this.callProvider(typePrompt, false);
        if (!completion) throw new Error('Failed to generate archetype summary');
        await this.saveToCache('maturity_summary', cacheContext, completion, refresh);
        return completion;
      }
      // ───────────────────────────────────────────────────────────────────────

      // Provide score interpretation context for the AI
      const scoreInterpretation = maxScore <= 100 
        ? `This is a 100-point scale. ${scorePercent >= 80 ? 'A score of ' + overallScore + ' is excellent (80%+).' : scorePercent >= 60 ? 'A score of ' + overallScore + ' is good (60-79%).' : 'A score of ' + overallScore + ' indicates room for growth.'}`
        : `This is a 500-point scale. ${overallScore >= 400 ? 'A score of ' + overallScore + ' is advanced.' : overallScore >= 300 ? 'A score of ' + overallScore + ' is developing.' : 'A score of ' + overallScore + ' is emerging.'}`;
      
      // Audience type guidance for AI
      const audienceGuidance = isIndividual 
        ? 'IMPORTANT: This is an INDIVIDUAL assessment. Write directly to the person (use "you", "your"). Do NOT reference "organization", "company", or "team" - focus on their personal development and growth.'
        : 'This is an ORGANIZATIONAL assessment. Reference the organization, company, and team where appropriate.';
      
      const noScoresInstruction = hideScoreAndNarratives
        ? '\nCRITICAL CONSTRAINT: Do NOT include any numeric scores, percentages, or X/Y notation anywhere in your output. Refer to dimensions by name only.\n'
        : '';

      const prompt = `You are a transformation expert from The Synozur Alliance LLC. Write a comprehensive executive summary.
${noScoresInstruction}
${audienceGuidance}

${knowledgeContext}

Assessment: ${modelName}
Overall Score: ${overallScore} out of ${maxScore}
Score Interpretation: ${scoreInterpretation}
${profileContext(userContext)}

STRUCTURE (DO NOT include these labels in your output - they are instructions only):

First paragraph (3-4 sentences):
Acknowledge their assessment progress with empathy and understanding. Reference the overall score and what it means for their journey. Use only verified profile facts when discussing context; do not assume responsibilities from an industry or a broad title. Use insights from the knowledge base above to provide context and perspective.

Second section (with bullet points):
Describe their key strengths:
• ${topStrengths[0]}
• ${topStrengths[1]}

Then describe priority growth areas:
• ${opportunities[0]}
• ${opportunities[1]}

Third paragraph (3-4 sentences):
Provide strategic insights about what these strengths and opportunities mean for their transformation. Connect to industry best practices from the knowledge base and potential outcomes. Reference specific success patterns and the strategic value of improvement.

Final paragraph (2-3 sentences):
Inspiring close about finding their North Star and how Synozur's expertise can help make the desirable achievable. Emphasize partnership and transformation potential.

CRITICAL: Write smooth, flowing paragraphs. Do NOT include labels like "Paragraph 1", "Paragraph 2", etc. in your output. Use section headings only where natural (e.g., "Your key strengths:", "Priority growth areas:"). Personalize using verified facts only; when the role is vague, do not infer a more specific one. Draw insights from the knowledge base to provide specific, actionable guidance.`;

      const completion = await this.callProvider(prompt, false); // Bypass word limit for comprehensive summary
      
      if (!completion) {
        throw new Error('Failed to generate maturity summary');
      }

      const summary = completion.trim();
      
      // Save to cache
      await this.saveToCache('maturity_summary', cacheContext, summary, refresh);
      
      return summary;
    } catch (error) {
      console.error('Error generating maturity summary:', error);
      if (refresh) throw error;
      // Return a fallback summary using percentage-based performance level
      const fallbackScorePercent = (overallScore / maxScore) * 100;
      const fallbackLevel = fallbackScorePercent >= 80 ? 'advanced' : fallbackScorePercent >= 60 ? 'developing' : 'emerging';
      return `${subjectTerm} ${fallbackLevel} maturity at ${overallScore}/${maxScore}.

Key strengths provide solid foundations. Priority areas offer clear transformation paths.

The Synozur Alliance LLC is here to help you find your North Star and make the desirable achievable.`;
    }
  }

  // Generate a summary of personalized recommendations
  async generateRecommendationsSummary(
    recommendations: Array<{ title: string; description: string; priority?: string }>,
    modelName: string,
    userContext?: { industry?: string; companySize?: string; jobTitle?: string },
    refresh = false
  ): Promise<string> {
    // Log the user context for debugging
    console.log('[AI Service] Generating roadmap for:', {
      modelName,
      userContext: userContext || 'No context provided',
      recommendationTitles: recommendations.slice(0, 3).map(r => r.title)
    });
    
    // Get model ID, slug, and class to fetch knowledge version and determine audience type
    let modelId: string | undefined;
    let modelSlug: string | undefined;
    let modelClass: string = 'organizational'; // Default to organizational
    try {
      const models = await db.select().from(schema.models).where(eq(schema.models.name, modelName)).limit(1);
      modelId = models[0]?.id;
      modelSlug = models[0]?.slug;
      modelClass = models[0]?.modelClass || 'organizational';
    } catch (error) {
      console.error('Error fetching modelId for knowledge context:', error);
    }
    
    // Determine subject language based on model class
    const isIndividual = modelClass === 'individual';

    // Get knowledge version hash for cache invalidation
    const knowledgeVersion = await this.getKnowledgeVersionHash(modelId);

    // Create a stable, detailed cache context
    // Include a stable string representation of userContext to ensure proper cache separation
    const userContextKey = userContext ? JSON.stringify({
      jobTitle: userContext.jobTitle || '',
      industry: userContext.industry || '',
      companySize: userContext.companySize || ''
    }) : 'no-context';
    
    const cacheContext = {
      promptVersion: SUMMARY_PROMPT_VERSION,
      recommendations: recommendations.slice(0, 3).map(r => ({ title: r.title, desc: r.description.substring(0, 100) })),
      modelName,
      userContextKey, // Use stable string instead of object
      knowledgeVersion
    };
    
    // Check cache first
    const cached = refresh ? null : await this.getCachedContent('recommendations_summary', cacheContext);
    if (cached) {
      console.log('[AI Service] Using cached roadmap content');
      return cached;
    }
    
    console.log('[AI Service] Generating new roadmap content (cache miss)');
    
    try {
      // Take up to 3 recommendations that actually exist
      const topRecs = recommendations.filter(r => r && r.title).slice(0, 3);
      
      // Don't generate roadmap if there are no recommendations
      if (topRecs.length === 0) {
        return `Your transformation journey is ready to begin. The Synozur Alliance LLC will help you navigate this path with expertise and partnership. Let's find your North Star together.`;
      }

      // Fetch knowledge context from uploaded documents (modelId already retrieved above)
      const knowledgeContext = await this.getKnowledgeContext(modelId);

      // Build dynamic section instructions with explicit title requirements
      const sectionInstructions = topRecs.map((rec, idx) => {
        const ordinal = idx === 0 ? 'First' : idx === 1 ? 'Second' : 'Third';
        return `## ${rec.title}

Write a ${3-4} sentence paragraph explaining this action. ${idx === 0 ? 'Explain why it\'s critical for their transformation and what it means in practical terms.' : idx === topRecs.length - 1 ? 'Explain how it completes the transformation framework and what specific steps it involves.' : 'Explain how it builds on the previous action and what specific steps it involves.'} Draw from the knowledge base for specific, actionable guidance.

CRITICAL: The section heading MUST be exactly "## ${rec.title}" - NOT "## ${ordinal} priority action" or "## ${ordinal} Priority Action" or any other variation. Use the EXACT title provided.`;
      }).join('\n\n');

      // Audience type guidance for AI
      const audienceGuidance = isIndividual 
        ? 'IMPORTANT: This is an INDIVIDUAL assessment. Write directly to the person (use "you", "your"). Do NOT reference "organization", "company", or "team" - focus on their personal development and growth.'
        : 'This is an ORGANIZATIONAL assessment. Reference the organization, company, and team where appropriate.';
      
      const prompt = `You are a transformation expert from The Synozur Alliance LLC. Write a comprehensive transformation roadmap.

${audienceGuidance}

${knowledgeContext}

CRITICAL CONTEXT - YOU MUST USE THIS EXACT INFORMATION:
Model: ${modelName}${modelSlug ? ` (${modelSlug})` : ''}
${profileContext(userContext)}

ABSOLUTELY CRITICAL PERSONALIZATION RULES - VIOLATION WILL RESULT IN REJECTION:
1. Address the reader directly. Use their job title only as supplied above; NEVER invent another role or treat the organization's industry as their department.
2. Only use knowledge base content that is directly relevant to "${modelName}" - IGNORE all other content
3. STRICTLY FORBIDDEN unless model name contains "GTM" or "Go-to-Market":
   - GTM (go-to-market) terminology
   - ISV (Independent Software Vendor) or SI (Systems Integrator) references
   - Microsoft partner program language
   - Partner development, partner ecosystems, or partner enablement
   - Technical implementation details like "Power Platform", "Power Automate", "connectors", or "APIs"
   - Solution provider or reseller guidance
4. Focus EXCLUSIVELY on strategic transformation guidance supported by the assessment and verified profile facts.
5. Keep language business-focused and role-appropriate, NOT technical or implementation-focused
6. If knowledge base contains GTM/partner/technical content, COMPLETELY IGNORE IT - use only strategic guidance

PRIORITY ACTION TITLES YOU MUST USE EXACTLY (${topRecs.length} actions):
${topRecs.map((r, i) => `${i + 1}. "${r.title}"`).join('\n')}

STRUCTURE:

Paragraph 1 - Opening (3-4 sentences):
Frame their unique transformation journey and what it means for ${isIndividual ? 'their personal growth' : 'their organization'}. Explain the strategic context and why focusing on these priority actions matters. Use insights from the knowledge base to provide specific guidance. End this paragraph with the lead-in phrase "Priority actions to focus on:" and then go STRAIGHT into the detailed sections below. Do NOT repeat the action titles as a separate bulleted list — each title appears exactly once, as its own section heading.

[BLANK LINE]

${sectionInstructions}

[BLANK LINE]

Paragraph ${topRecs.length + 2} - Business Outcomes (3-4 sentences):
Connect ${topRecs.length === 1 ? 'this priority action' : `all ${topRecs.length} priority actions`} to tangible business outcomes and expected transformation results. Explain the ROI, measurable improvements, and value they'll see. Reference strategic value patterns from the knowledge base.

[BLANK LINE]

Paragraph ${topRecs.length + 3} - Closing (2-3 sentences):
Describe how Synozur's expertise and partnership approach will accelerate their journey. MUST end with EXACTLY this phrase: "Let's find your North Star together."

ABSOLUTELY CRITICAL FORMATTING RULES - FAILURE TO FOLLOW WILL RESULT IN REJECTION:
1. NEVER EVER use generic placeholders like "Priority Action 1", "Second priority action", "Third priority action", "First Priority Action", etc.
2. ALWAYS use MARKDOWN FORMAT with ## for each section heading followed by the EXACT title
3. For example, if the title is "Industry Leader", write "## Industry Leader" NOT "## Third priority action"
4. Section headings MUST use the EXACT titles provided above - NO EXCEPTIONS
5. Each section MUST be separated by a blank line (double newline: \\n\\n)
6. Do NOT include a bulleted preview list of the action titles — each title must appear only once, as its "## " section heading
7. Write in a smooth, flowing narrative style
8. End with the EXACT phrase: "Let's find your North Star together."
9. Do not make role-specific claims unsupported by the verified job title; use "you" when the title is broad.
10. Draw specific insights from the knowledge base to provide actionable guidance
11. ONLY generate sections for the ${topRecs.length} priority actions provided - DO NOT invent additional actions
12. REMINDER: Use "## [Exact Title]" format for each section heading - this is MANDATORY

OUTPUT FORMAT EXAMPLE (structure only, not actual content):
[Opening paragraph text here... ending with] Priority actions to focus on:

${topRecs.map(r => `## ${r.title}\n[explanation paragraph...]`).join('\n\n')}

[Business outcomes paragraph...]

[Closing paragraph...] Let's find your North Star together.

FINAL REMINDER: Each section heading MUST start with "## " followed by the EXACT title (e.g., "## ${topRecs[0]?.title || 'Build Strategy'}"). NEVER use generic placeholders like "Third priority action".`;

      const completion = await this.callProvider(prompt, false); // Bypass word limit for comprehensive roadmap
      
      if (!completion) {
        throw new Error('Failed to generate recommendations summary');
      }

      const summary = completion.trim();
      
      // Save to cache
      await this.saveToCache('recommendations_summary', cacheContext, summary, refresh);
      
      return summary;
    } catch (error) {
      console.error('Error generating recommendations summary:', error);
      if (refresh) throw error;
      // Return a fallback summary
      return `Your transformation roadmap focuses on:
• Strengthening foundational capabilities
• Building strategic advantages
• Accelerating growth initiatives

The Synozur Alliance LLC will help you navigate this journey with expertise and partnership. Let's find your North Star together.`;
    }
  }

  // Generate a portfolio narrative across multiple completed models for the
  // Cross-Model Insights & Trends view. Uses the same provider registry,
  // 90-day cache, and graceful fallback as other AI summary methods.
  async generatePortfolioNarrative(
    scope: 'user' | 'tenant',
    portfolio: {
      models: Array<{
        modelName: string;
        modelClass: string;
        latestScorePercent: number;
        assessmentCount: number;
        trendDirection: 'up' | 'down' | 'flat' | 'single';
        trendDelta: number; // percentage points
      }>;
      crossModelDimensions: Array<{ label: string; averagePercent: number; modelCount: number }>;
      cohortSize?: number;
    },
    userContext?: { industry?: string; companySize?: string; jobTitle?: string }
  ): Promise<string> {
    const { models, crossModelDimensions, cohortSize } = portfolio;

    // No data → no AI call
    if (models.length === 0) {
      return scope === 'tenant'
        ? `No completed assessments yet across this organization. Once team members start completing maturity assessments, portfolio insights will appear here.`
        : `Welcome! Once you complete a maturity assessment, your personal insights will appear here. The Synozur Alliance LLC is here to help you find your North Star and make the desirable achievable.`;
    }

    // Identify subject voice based on scope and model classes
    const allIndividual = scope === 'user' && models.every(m => m.modelClass === 'individual');
    const subjectIntro = scope === 'tenant'
      ? `This organization`
      : allIndividual
        ? `You`
        : `Your portfolio`;

    // Sort dimensions by score for strengths/gaps
    const sortedDims = [...crossModelDimensions].sort((a, b) => b.averagePercent - a.averagePercent);
    const topStrengths = sortedDims.slice(0, 3);
    const topGaps = sortedDims.slice(-3).reverse();

    // Sort models by latest score
    const sortedModels = [...models].sort((a, b) => b.latestScorePercent - a.latestScorePercent);
    const strongestModel = sortedModels[0];
    const weakestModel = sortedModels[sortedModels.length - 1];

    const cacheContext = {
      scope,
      models: models.map(m => ({
        n: m.modelName,
        s: Math.round(m.latestScorePercent),
        c: m.assessmentCount,
        t: m.trendDirection,
      })),
      dims: crossModelDimensions.map(d => ({ l: d.label, s: Math.round(d.averagePercent) })),
      cohortSize: cohortSize ?? 0,
      userContext: userContext || {},
    };

    // Check cache first
    const cached = await this.getCachedContent('portfolio_narrative', cacheContext);
    if (cached) {
      return cached;
    }

    try {
      const dimList = (arr: typeof topStrengths) =>
        arr.length > 0
          ? arr.map(d => `• ${d.label} — ${Math.round(d.averagePercent)}% (across ${d.modelCount} model${d.modelCount === 1 ? '' : 's'})`).join('\n')
          : '• (no dimensions captured)';

      const modelList = sortedModels
        .map(m => {
          const trend = m.trendDirection === 'up'
            ? `trending up by ${m.trendDelta} points`
            : m.trendDirection === 'down'
              ? `trending down by ${Math.abs(m.trendDelta)} points`
              : m.trendDirection === 'single'
                ? 'single completion'
                : 'flat';
          return `• ${m.modelName}: ${Math.round(m.latestScorePercent)}% latest, ${m.assessmentCount} assessment${m.assessmentCount === 1 ? '' : 's'}, ${trend}`;
        })
        .join('\n');

      const audienceGuidance = scope === 'tenant'
        ? `IMPORTANT: This is an aggregated view across ${cohortSize ?? 'multiple'} people in an organization. Write about "the organization" or "your teams" — never about an individual. Do not name people.`
        : allIndividual
          ? `IMPORTANT: This is a personal portfolio of INDIVIDUAL assessments. Write directly to the person ("you", "your"). Do not reference an organization or team.`
          : `IMPORTANT: This is a personal portfolio that may mix individual and organizational assessments. Use "your" and frame insights at the person + their organization level.`;

      const userContextLine = userContext && (userContext.jobTitle || userContext.industry)
        ? `Reader Context: ${userContext.jobTitle || 'Leader'} in ${userContext.industry || 'their industry'}${userContext.companySize ? `, ${userContext.companySize} company` : ''}.`
        : '';

      const prompt = `You are a transformation expert from The Synozur Alliance LLC. Write a concise portfolio narrative (~250 words) that ties together insights across multiple maturity assessments.

${audienceGuidance}
${userContextLine}

PORTFOLIO SNAPSHOT:
${modelList}

CROSS-MODEL STRENGTHS (highest average across the portfolio):
${dimList(topStrengths)}

CROSS-MODEL GAPS (lowest average across the portfolio):
${dimList(topGaps)}

STRONGEST MODEL: ${strongestModel.modelName} at ${Math.round(strongestModel.latestScorePercent)}%
WEAKEST MODEL: ${weakestModel.modelName} at ${Math.round(weakestModel.latestScorePercent)}%

STRUCTURE (write smooth markdown, no labels):

## Portfolio Snapshot
One paragraph (3-4 sentences) describing the overall maturity story. Mention the strongest and weakest models by name and what that pattern suggests.

## Cross-Model Strengths
A short paragraph (2-3 sentences) explaining what the top strengths reveal as a unifying capability. Reference 1-2 of the listed strengths by name.

## Priority Focus Areas
A short paragraph (2-3 sentences) explaining what the gaps signal and which 1-2 of the listed gaps deserve immediate attention.

## Recommended Next Steps
A short paragraph (2-3 sentences) with concrete next steps (e.g., focus a quarter on a specific dimension, retake a model in 90 days, broaden the assessment portfolio). Close by emphasizing partnership with The Synozur Alliance LLC and end with the exact phrase: "Let's find your North Star together."

RULES:
- Use only the data above; do not fabricate scores or dimensions that are not listed.
- Keep total length around 250 words.
- Use ## markdown headings exactly as written above.
- No emoji. No bullet lists outside what I explicitly model in the data section.`;

      const completion = await this.callProvider(prompt, false);
      if (!completion) {
        throw new Error('Empty completion for portfolio narrative');
      }
      const narrative = completion.trim();
      await this.saveToCache('portfolio_narrative', cacheContext, narrative);
      return narrative;
    } catch (error) {
      console.error('Error generating portfolio narrative:', error);
      // Graceful fallback when AI is unavailable
      const strongestPct = Math.round(strongestModel.latestScorePercent);
      const weakestPct = Math.round(weakestModel.latestScorePercent);
      const strengthLabel = topStrengths[0]?.label;
      const gapLabel = topGaps[0]?.label;

      return `## Portfolio Snapshot
${subjectIntro} ${scope === 'tenant' ? 'has' : 'have'} ${models.length} model${models.length === 1 ? '' : 's'} in the portfolio. ${strongestModel.modelName} is the strongest at ${strongestPct}%${weakestModel !== strongestModel ? `, while ${weakestModel.modelName} sits at ${weakestPct}%` : ''}.

## Cross-Model Strengths
${strengthLabel ? `${strengthLabel} stands out as a consistent strength across the portfolio.` : 'Strengths will surface as more dimensions are captured.'}

## Priority Focus Areas
${gapLabel ? `${gapLabel} is the most consistent gap and a natural place to focus attention.` : 'Focus areas will surface once more dimensions are captured.'}

## Recommended Next Steps
Schedule a focused review of the lowest-scoring model and consider retaking it in 90 days to measure progress. The Synozur Alliance LLC will help you navigate this journey with expertise and partnership. Let's find your North Star together.`;
    }
  }

  // Rewrite an answer option to be more contextual to the specific question
  async rewriteAnswer(question: string, answer: string, score: number, modelContext?: string): Promise<string> {
    try {
      const maturityLevel = this.getMaturityLevel(score);
      
      // Define what each maturity level means in concrete terms
      const levelGuidance: Record<string, string> = {
        'Ad Hoc': 'Describes MINIMAL or NO formal processes - activities are reactive, informal, and unstructured. Focus on basic awareness or initial exploration.',
        'Initial': 'Describes BASIC processes that are just beginning to be established - still inconsistent and dependent on individuals. Focus on early-stage implementation.',
        'Developing': 'Describes DEFINED processes that are documented and becoming standardized - not yet optimized. Focus on systematic implementation.',
        'Managed': 'Describes MEASURED processes that are actively monitored and controlled - well-established practices. Focus on quantitative management.',
        'Optimizing': 'Describes CONTINUOUS IMPROVEMENT processes - innovation-focused, predictive, and adaptive. Focus on industry-leading practices.'
      };
      
      const prompt = `You are an expert in maturity assessments. Rewrite this answer option to be more specific to the question while accurately reflecting the ${maturityLevel} maturity level.

Question: ${question}
Current Answer: ${answer}
Score: ${score}/100 
Maturity Level: ${maturityLevel}
${modelContext ? `Model Context: ${modelContext}` : ''}

CRITICAL LEVEL GUIDANCE for ${maturityLevel}:
${levelGuidance[maturityLevel]}

STRICT RULES:
1. MAXIMUM 20 words (keep it concise!)
2. Describe CURRENT state capabilities, NOT future aspirations or recommendations
3. ${maturityLevel === 'Ad Hoc' || maturityLevel === 'Initial' ? 'Use language like: "limited", "informal", "ad hoc", "beginning to", "minimal"' : maturityLevel === 'Developing' ? 'Use language like: "defined", "documented", "standardized", "systematic"' : maturityLevel === 'Managed' ? 'Use language like: "measured", "controlled", "optimized", "data-driven"' : 'Use language like: "continuous", "innovative", "predictive", "industry-leading"'}
4. Be specific to the question context
5. Do NOT include recommendations, next steps, or improvement suggestions
6. Do NOT describe capabilities from higher maturity levels

Return ONLY the rewritten answer text (20 words maximum, no preamble).`;

      const completion = await this.callProvider(prompt);
      
      if (!completion) {
        throw new Error('Failed to rewrite answer');
      }

      return completion.trim();
    } catch (error) {
      console.error('Error rewriting answer:', error);
      throw error;
    }
  }

  /**
   * Call the admin-configured provider (with the usual fallback chain) using a
   * caller-supplied system prompt instead of the assessment-consultant
   * defaults. Used by interactives that need strict, structured output.
   */
  async generateWithSystemPrompt(
    prompt: string,
    systemPrompt: string,
    options?: { maxTokens?: number; temperature?: number },
  ): Promise<string> {
    return this.callProvider(prompt, false, {
      systemPrompt,
      maxTokens: options?.maxTokens,
      temperature: options?.temperature,
    });
  }

  // Public method for generating text (for compatibility with admin endpoints)
  async generateText(prompt: string, options?: GenerateOptions): Promise<any> {
    try {
      // If outputFormat is 'json', we need to provide a basic schema
      const responseFormat = options?.outputFormat === 'json' ? z.object({}).passthrough() : undefined;
      
      const completion = await this.callProvider(prompt);

      // If JSON format was requested, parse and return the object
      if (options?.outputFormat === 'json') {
        try {
          return JSON.parse(completion);
        } catch (e) {
          console.error('Failed to parse JSON response:', e);
          throw new Error('Invalid JSON response from AI');
        }
      }

      return completion;
    } catch (error: any) {
      console.error('Error in generateText:', error);
      // Re-throw with original error message for better debugging
      throw error;
    }
  }

  async generateRecommendations(context: RecommendationContext): Promise<GeneratedRecommendation[]> {
    try {
      const prompt = this.buildRecommendationPrompt(context);
      
      const completion = await this.callProvider(prompt);
      
      if (!completion) {
        return this.getFallbackRecommendations(context);
      }

      const parsed = recommendationSchema.safeParse(JSON.parse(completion));
      if (!parsed.success) {
        console.error('Failed to parse recommendations:', parsed.error);
        return this.getFallbackRecommendations(context);
      }

      return parsed.data.recommendations;
    } catch (error) {
      console.error('Error generating recommendations:', error);
      return this.getFallbackRecommendations(context);
    }
  }

  // Generate interpretation for assessment results
  async generateInterpretation(request: InterpretationRequest) {
    try {
      const prompt = this.buildInterpretationPrompt(request);
      
      const completion = await this.callProvider(prompt);
      
      if (!completion) {
        return null;
      }

      const parsed = interpretationSchema.safeParse(JSON.parse(completion));
      if (!parsed.success) {
        console.error('Failed to parse interpretation:', parsed.error);
        return null;
      }

      return parsed.data;
    } catch (error) {
      console.error('Error generating interpretation:', error);
      return null;
    }
  }

  // Suggest resources for a specific dimension or model
  async suggestResources(
    topic: string, 
    context: { industry?: string; companySize?: string; currentScore?: number }
  ) {
    try {
      const prompt = this.buildResourcePrompt(topic, context);
      
      const completion = await this.callProvider(prompt);
      
      if (!completion) {
        return [];
      }

      const parsed = resourceSuggestionSchema.safeParse(JSON.parse(completion));
      if (!parsed.success) {
        console.error('Failed to parse resources:', parsed.error);
        return [];
      }

      return parsed.data.resources.sort((a, b) => b.relevanceScore - a.relevanceScore);
    } catch (error) {
      console.error('Error suggesting resources:', error);
      return [];
    }
  }

  // Core AI call — uses the admin-configured provider/model, falls back down the chain on failure
  private async callProvider(
    prompt: string,
    enforceShortResponse: boolean = true,
    overrides?: Partial<Pick<AICallOptions, 'systemPrompt' | 'maxTokens' | 'temperature'>>,
  ): Promise<string> {
    const baseOptions: AICallOptions = { systemPrompt: '', enforceShortResponse, ...overrides };

    // Read active config from DB (provider + model chosen in Admin Settings)
    const config = await providerRegistry.getActiveConfig();
    const primary = providerRegistry.get(config.providerId);

    if (primary?.isAvailable()) {
      try {
        console.log(`[AIService] calling ${primary.displayName} / ${config.modelId || 'default'}`);
        return await primary.call(prompt, { ...baseOptions, modelOverride: config.modelId || undefined });
      } catch (error: any) {
        console.error(`[AIService] primary provider ${primary.id} failed, trying fallback:`, error?.message);
      }
    }

    // Fallback chain — skip the already-attempted primary
    const fallbacks = providerRegistry.getFallbackChain().filter(p => p.id !== config.providerId);
    let lastError: Error | null = null;
    for (const provider of fallbacks) {
      try {
        console.log(`[AIService] fallback: ${provider.displayName}`);
        return await provider.call(prompt, baseOptions);
      } catch (error: any) {
        console.error(`[AIService] fallback ${provider.id} failed:`, error?.message);
        lastError = error;
      }
    }

    throw new Error(`All AI providers failed. Last: ${lastError?.message ?? 'no available provider'}`);
  }

  // Build recommendation prompt
  private buildRecommendationPrompt(context: RecommendationContext): string {
    const { assessment, model, dimensions, user, scores } = context;
    
    const dimensionScores = dimensions.map(d => {
      const score = scores[d.id] || 0;
      return `- ${d.label}: ${score}/500 (${this.getMaturityLevel(score)})`;
    }).join('\n');

    const userContext = user ? `
Industry: ${user.industry || 'Not specified'}
Company Size: ${user.companySize || 'Not specified'}
Role: ${user.jobTitle || 'Not specified'}
Country: ${user.country || 'Not specified'}` : 'User context not available';

    // No baked-in grounding - using only knowledge base documents uploaded by users
    const grounding = '';

    return `Generate personalized recommendations for this maturity assessment:

Model: ${model.name}
${model.description || ''}

Assessment Scores:
${dimensionScores}

User Context:
${userContext}

${grounding}

Generate 3-5 specific, actionable recommendations in JSON format.
Prioritize by impact (high/medium/low).
Each recommendation should include:
- Clear title
- Detailed description of what to do
- Expected outcome if implemented
- 2-3 relevant resources (prefer Synozur.com content when applicable)

Focus on the lowest-scoring dimensions first.
Make recommendations specific to the industry and company size when possible.

Return as JSON with structure:
{
  "recommendations": [{
    "priority": "high|medium|low",
    "title": "string",
    "description": "string", 
    "expectedOutcome": "string",
    "resources": [{
      "title": "string",
      "url": "string",
      "source": "synozur|external"
    }]
  }]
}`;
  }

  // Build interpretation prompt
  private buildInterpretationPrompt(request: InterpretationRequest): string {
    const maturityName = this.getMaturityLevel(request.maturityLevel * 100);
    
    return `Generate an interpretation for this maturity assessment result:

Maturity Level: ${maturityName} (${request.maturityLevel}/5)
${request.industryContext ? `Industry: ${request.industryContext}` : ''}
${request.companySize ? `Company Size: ${request.companySize}` : ''}

Provide:
1. A comprehensive interpretation of what this maturity level means (2-3 paragraphs)
2. 3-4 key insights about organizations at this level
3. A clear improvement path to reach the next level
4. Industry benchmark comparison (if industry context provided)

Return as JSON with structure:
{
  "interpretation": "string",
  "keyInsights": ["string"],
  "improvementPath": "string",
  "industryBenchmark": "string" (optional)
}`;
  }

  // Build resource suggestion prompt
  private buildResourcePrompt(topic: string, context: any): string {
    return `Suggest relevant resources for improving in this area:

Topic: ${topic}
${context.industry ? `Industry: ${context.industry}` : ''}
${context.companySize ? `Company Size: ${context.companySize}` : ''}
${context.currentScore !== undefined ? `Current Maturity: ${this.getMaturityLevel(context.currentScore)}` : ''}

Provide 5-7 highly relevant resources.
Prioritize content from Synozur.com when available.
Include a mix of content types (articles, guides, tools, etc.).

Return as JSON with structure:
{
  "resources": [{
    "title": "string",
    "description": "string",
    "url": "string",
    "type": "article|guide|video|tool|whitepaper",
    "relevanceScore": 0.0-1.0,
    "source": "synozur|external"
  }]
}`;
  }

  // Get maturity level name from score
  private getMaturityLevel(score: number): string {
    if (score >= 400) return 'Optimizing';
    if (score >= 300) return 'Managed';
    if (score >= 200) return 'Developing';
    if (score >= 100) return 'Initial';
    return 'Ad Hoc';
  }

  // Generate aggregate insights and trends from a set of assessments
  async generateAssessmentInsights(assessments: {
    id: string;
    modelName: string;
    modelId?: string;
    totalScore: number;
    maxScore: number;
    completedAt: Date | null;
    dimensionScores: Record<string, number>;
    dimensionLabels: Record<string, string>;
    userContext?: {
      industry?: string;
      companySize?: string;
      jobTitle?: string;
      country?: string;
    };
    isProxy?: boolean;
    tags?: string[];
    assessmentMode?: string;
    archetypeLabel?: string | null;
    typeTally?: Record<string, number>;
  }[]): Promise<{
    summary: string;
    keyFindings: string[];
    trends: string[];
    recommendations: string[];
    strengthAreas: string[];
    improvementAreas: string[];
  }> {
    try {
      if (assessments.length === 0) {
        return {
          summary: "No assessments available for analysis.",
          keyFindings: [],
          trends: [],
          recommendations: [],
          strengthAreas: [],
          improvementAreas: []
        };
      }

      // Type / propensity (archetype) models carry no numeric score. When the
      // ENTIRE batch is archetype-based, analyze the archetype distribution,
      // demographics, and overlap instead of averaging everyone's score to 0.
      const typeAssessments = assessments.filter(a => a.assessmentMode === 'type');
      if (typeAssessments.length === assessments.length) {
        return await this.generateTypeAssessmentInsights(assessments);
      }
      // Mixed batch (scored + type): exclude the archetype assessments from the
      // score-based aggregation below so their (intentionally 0) scores don't
      // skew the averages and distributions.
      if (typeAssessments.length > 0) {
        assessments = assessments.filter(a => a.assessmentMode !== 'type');
      }

      // Aggregate statistics - use actual scores on 500 scale, not percentages
      const totalAssessments = assessments.length;
      const avgScore = Math.round(assessments.reduce((sum, a) => sum + a.totalScore, 0) / totalAssessments);
      const maxScore = assessments[0]?.maxScore || 500;
      
      // Group by model
      const modelGroups = assessments.reduce((acc, a) => {
        if (!acc[a.modelName]) acc[a.modelName] = [];
        acc[a.modelName].push(a);
        return acc;
      }, {} as Record<string, typeof assessments>);
      
      // Check if all assessments are from a single model (for knowledge grounding)
      const modelIdSet = new Set(assessments.map(a => a.modelId).filter(Boolean));
      const uniqueModelIds = Array.from(modelIdSet);
      const isSingleModel = uniqueModelIds.length === 1;
      
      // Determine model class for appropriate language (individual vs organizational)
      let modelClass: string = 'organizational'; // Default to organizational
      if (isSingleModel && uniqueModelIds[0]) {
        try {
          const models = await db.select().from(schema.models).where(eq(schema.models.id, uniqueModelIds[0])).limit(1);
          modelClass = models[0]?.modelClass || 'organizational';
        } catch (error) {
          console.error('Error fetching model class for bulk analysis:', error);
        }
      }
      const isIndividual = modelClass === 'individual';
      
      // Aggregate tags for analysis
      const tagCounts: Record<string, { count: number; totalScore: number }> = {};
      assessments.forEach(a => {
        (a.tags || []).forEach(tag => {
          if (!tagCounts[tag]) tagCounts[tag] = { count: 0, totalScore: 0 };
          tagCounts[tag].count += 1;
          tagCounts[tag].totalScore += a.totalScore;
        });
      });

      // Aggregate dimension scores - use actual scores not percentages
      const dimensionAggregates: Record<string, { total: number; count: number; label: string }> = {};
      assessments.forEach(a => {
        Object.entries(a.dimensionScores).forEach(([dimId, score]) => {
          if (!dimensionAggregates[dimId]) {
            dimensionAggregates[dimId] = { total: 0, count: 0, label: a.dimensionLabels[dimId] || dimId };
          }
          dimensionAggregates[dimId].total += score;
          dimensionAggregates[dimId].count += 1;
        });
      });

      const dimensionAverages = Object.entries(dimensionAggregates)
        .map(([id, data]) => ({
          id,
          label: data.label,
          avgScore: Math.round(data.total / data.count)
        }))
        .sort((a, b) => b.avgScore - a.avgScore);

      // Industry breakdown - use actual scores (exclude unspecified)
      const industryBreakdown = assessments.reduce((acc, a) => {
        const industry = a.userContext?.industry;
        if (!industry || industry.trim() === '') return acc; // Skip unspecified
        if (!acc[industry]) acc[industry] = { count: 0, totalScore: 0 };
        acc[industry].count += 1;
        acc[industry].totalScore += a.totalScore;
        return acc;
      }, {} as Record<string, { count: number; totalScore: number }>);

      // Company size breakdown - use actual scores (exclude unspecified)
      const companySizeBreakdown = assessments.reduce((acc, a) => {
        const size = a.userContext?.companySize;
        if (!size || size.trim() === '') return acc; // Skip unspecified
        if (!acc[size]) acc[size] = { count: 0, totalScore: 0 };
        acc[size].count += 1;
        acc[size].totalScore += a.totalScore;
        return acc;
      }, {} as Record<string, { count: number; totalScore: number }>);

      // Time trends (by month) - use actual scores
      const monthlyTrends = assessments
        .filter(a => a.completedAt)
        .reduce((acc, a) => {
          const month = new Date(a.completedAt!).toISOString().slice(0, 7);
          if (!acc[month]) acc[month] = { count: 0, totalScore: 0 };
          acc[month].count += 1;
          acc[month].totalScore += a.totalScore;
          return acc;
        }, {} as Record<string, { count: number; totalScore: number }>);
      
      // Fetch knowledge context if single model
      let knowledgeContext = '';
      if (isSingleModel && uniqueModelIds[0]) {
        knowledgeContext = await this.getKnowledgeContext(uniqueModelIds[0]);
      }
      
      // Tag breakdown section
      const tagBreakdown = Object.entries(tagCounts).length > 0
        ? Object.entries(tagCounts)
            .sort((a, b) => b[1].count - a[1].count)
            .map(([tag, data]) => `- ${tag}: ${data.count} assessments, avg score ${Math.round(data.totalScore / data.count)}/${maxScore}`)
            .join('\n')
        : 'No tags assigned';

      // Audience-appropriate terminology
      const subjectTermPlural = isIndividual ? 'participants' : 'organizations';
      const subjectTermSingular = isIndividual ? 'participant' : 'organization';
      const maturityContext = isIndividual ? 'individual maturity and personal development' : 'organizational maturity';
      const readinessContext = isIndividual ? 'personal readiness and growth potential' : 'organizational readiness';
      const capabilitiesContext = isIndividual ? 'individual capabilities and competencies' : 'organizational capabilities';
      
      // Audience guidance for the AI
      const audienceGuidance = isIndividual 
        ? `IMPORTANT AUDIENCE CONTEXT: These are INDIVIDUAL assessments of people (e.g., conference attendees, employees, professionals). 
           Use individual-centric language: "participants", "individuals", "people", "respondents", "professionals".
           Do NOT use organizational language like "organizations", "companies", or "teams" - these are personal maturity assessments.`
        : `AUDIENCE CONTEXT: These are ORGANIZATIONAL assessments. Reference organizations, companies, and teams appropriately.`;
      
      // Build the analysis prompt with 500-point scale
      const prompt = `Analyze this set of ${totalAssessments} maturity assessments and provide strategic insights about ${maturityContext}.

${audienceGuidance}

${knowledgeContext ? `KNOWLEDGE BASE CONTEXT (Use this to ground your analysis):\n${knowledgeContext}\n\n` : ''}CRITICAL INSTRUCTIONS:
- All scores are on a ${maxScore}-point scale (not percentages)
- Focus EXCLUSIVELY on what the data reveals about ${capabilitiesContext} and MATURITY LEVELS
- Do NOT comment on data collection, data quality, assessment methodology, or survey completion rates
- Do NOT mention or analyze missing demographic information - if someone didn't specify their industry or company size, that's their choice and is irrelevant to the maturity analysis
- Do NOT suggest improving data collection or encouraging more complete profiles
- ONLY analyze the actual maturity scores and what they reveal about ${readinessContext}
- Provide strategic insights about maturity state, transformation opportunities, and ${isIndividual ? 'professional development paths' : 'competitive positioning'}

ASSESSMENT DATA SUMMARY:
- Total Assessments: ${totalAssessments}
- Average Overall Score: ${avgScore}/${maxScore}
- Score Range: ${Math.min(...assessments.map(a => a.totalScore))} - ${Math.max(...assessments.map(a => a.totalScore))}
- Date Range: ${assessments.filter(a => a.completedAt).length > 0 ? 
  `${new Date(Math.min(...assessments.filter(a => a.completedAt).map(a => a.completedAt!.getTime()))).toLocaleDateString()} to ${new Date(Math.max(...assessments.filter(a => a.completedAt).map(a => a.completedAt!.getTime()))).toLocaleDateString()}` : 
  'N/A'}
- Proxy Assessments: ${assessments.filter(a => a.isProxy).length}
- Direct Assessments: ${assessments.filter(a => !a.isProxy).length}

MODELS ASSESSED:
${Object.entries(modelGroups).map(([name, group]) => 
  `- ${name}: ${group.length} assessments, avg score ${Math.round(group.reduce((sum, a) => sum + a.totalScore, 0) / group.length)}/${maxScore}`
).join('\n')}

TAG BREAKDOWN:
${tagBreakdown}

DIMENSION PERFORMANCE (Average Scores out of ${maxScore}):
${dimensionAverages.slice(0, 10).map(d => `- ${d.label}: ${d.avgScore}/${maxScore}`).join('\n')}

${Object.keys(industryBreakdown).length > 0 ? `INDUSTRY BREAKDOWN (respondents who specified):
${Object.entries(industryBreakdown)
  .sort((a, b) => b[1].count - a[1].count)
  .slice(0, 8)
  .map(([ind, data]) => `- ${ind}: ${data.count} assessments, avg score ${Math.round(data.totalScore / data.count)}/${maxScore}`)
  .join('\n')}` : ''}

${Object.keys(companySizeBreakdown).length > 0 ? `COMPANY SIZE BREAKDOWN (respondents who specified):
${Object.entries(companySizeBreakdown)
  .sort((a, b) => b[1].count - a[1].count)
  .map(([size, data]) => `- ${size}: ${data.count} assessments, avg score ${Math.round(data.totalScore / data.count)}/${maxScore}`)
  .join('\n')}` : ''}

MONTHLY TRENDS:
${Object.entries(monthlyTrends)
  .sort((a, b) => a[0].localeCompare(b[0]))
  .map(([month, data]) => `- ${month}: ${data.count} assessments, avg score ${Math.round(data.totalScore / data.count)}/${maxScore}`)
  .join('\n')}

Based on this data, provide a comprehensive analysis in JSON format:
{
  "summary": "A 2-3 paragraph executive summary focusing on what the maturity scores reveal about ${capabilitiesContext}, ${readinessContext}, and strategic positioning. Highlight patterns that indicate maturity strengths and gaps across the ${subjectTermPlural}.",
  "keyFindings": ["Finding 1", "Finding 2", ...], // 4-6 key findings about MATURITY patterns - what the scores reveal about ${isIndividual ? 'individual growth and development readiness' : 'organizational transformation readiness'}
  "trends": ["Trend 1", "Trend 2", ...], // 3-5 notable trends in MATURITY LEVELS over time or across segments
  "recommendations": ["Recommendation 1", ...], // 3-5 strategic recommendations for ADVANCING MATURITY based on current state - NOT about data collection
  "strengthAreas": ["Area 1", ...], // Top 3-4 DIMENSIONS showing highest maturity levels based on dimension scores
  "improvementAreas": ["Area 1", ...] // Top 3-4 DIMENSIONS with lowest maturity that need attention based on dimension scores
}

ABSOLUTE RULES FOR YOUR RESPONSE:
- strengthAreas and improvementAreas MUST be dimension names from the DIMENSION PERFORMANCE section above
- recommendations MUST be about advancing ${isIndividual ? 'individual' : 'organizational'} maturity, NOT about data collection or profile completion
- Do NOT mention incomplete demographics, unknown industries, or missing data
- Focus 100% on what the maturity scores tell us about ${capabilitiesContext}
- ${isIndividual ? 'Use individual-centric language throughout (participants, individuals, people) - NOT organizational language' : 'Reference organizations appropriately'}`;

      const response = await this.callProvider(prompt, false);
      
      // Parse JSON response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('Failed to parse AI response as JSON');
      }
      
      const parsed = JSON.parse(jsonMatch[0]);
      
      return {
        summary: parsed.summary || "Analysis complete.",
        keyFindings: parsed.keyFindings || [],
        trends: parsed.trends || [],
        recommendations: parsed.recommendations || [],
        strengthAreas: parsed.strengthAreas || [],
        improvementAreas: parsed.improvementAreas || []
      };
    } catch (error) {
      console.error('Error generating assessment insights:', error);
      throw new Error('Failed to generate assessment insights: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  }

  // Population insights for type / propensity (archetype) assessments. These
  // have no numeric score, so we analyze the archetype distribution across the
  // population, demographic patterns, and the overlap/commonality between
  // archetypes (strongest secondary tendencies), grounded in the archetype
  // definitions and the model's knowledge base.
  private async generateTypeAssessmentInsights(assessments: {
    id: string;
    modelName: string;
    modelId?: string;
    completedAt: Date | null;
    userContext?: { industry?: string; companySize?: string; jobTitle?: string; country?: string };
    isProxy?: boolean;
    tags?: string[];
    archetypeLabel?: string | null;
    typeTally?: Record<string, number>;
  }[]): Promise<{
    summary: string;
    keyFindings: string[];
    trends: string[];
    recommendations: string[];
    strengthAreas: string[];
    improvementAreas: string[];
  }> {
    try {
      const total = assessments.length;
      const modelName = assessments[0]?.modelName || 'Assessment';

      // Resolve archetype definitions + grounding doc when all from one model.
      const uniqueModelIds = Array.from(
        new Set(assessments.map(a => a.modelId).filter(Boolean))
      ) as string[];
      const isSingleModel = uniqueModelIds.length === 1;

      let modelTypes: Array<{
        key: string;
        name: string;
        tagline?: string | null;
        description?: string | null;
        superpowers?: string[] | null;
        proTip?: string | null;
      }> = [];
      let modelClass = 'individual';
      let knowledgeContext = '';

      if (isSingleModel) {
        try {
          modelTypes = await db.select()
            .from(schema.modelTypes)
            .where(eq(schema.modelTypes.modelId, uniqueModelIds[0]));
          const models = await db.select()
            .from(schema.models)
            .where(eq(schema.models.id, uniqueModelIds[0]))
            .limit(1);
          modelClass = models[0]?.modelClass || 'individual';
          knowledgeContext = await this.getKnowledgeContext(uniqueModelIds[0]);
        } catch (error) {
          console.error('Error loading archetype context for insights:', error);
        }
      }

      // Pure population aggregation (unit-tested in scoring.test.ts).
      const agg = aggregateTypeInsights(
        assessments.map(a => ({
          archetypeLabel: a.archetypeLabel,
          typeTally: a.typeTally,
          userContext: a.userContext,
        })),
        modelTypes.map(t => ({ key: t.key, name: t.name })),
      );
      const {
        archetypeCounts,
        propensityByName,
        totalVotes,
        byIndustry,
        bySize,
        byRole,
      } = agg;

      // Formatting helpers.
      const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);
      const fmtCounts = (obj: Record<string, number>, denom: number) =>
        Object.entries(obj).sort((a, b) => b[1] - a[1])
          .map(([k, v]) => `- ${k}: ${v} (${pct(v, denom)}%)`).join('\n') || '- (none)';
      const fmtCrossTab = (obj: Record<string, Record<string, number>>) => {
        const segs = Object.entries(obj);
        if (segs.length === 0) return '';
        return segs
          .sort((a, b) =>
            Object.values(b[1]).reduce((s, n) => s + n, 0) -
            Object.values(a[1]).reduce((s, n) => s + n, 0))
          .slice(0, 8)
          .map(([seg, dist]) => {
            const segTotal = Object.values(dist).reduce((s, n) => s + n, 0);
            const top = Object.entries(dist).sort((a, b) => b[1] - a[1]).slice(0, 3)
              .map(([k, v]) => `${k} ${pct(v, segTotal)}%`).join(', ');
            return `- ${seg} (n=${segTotal}): ${top}`;
          }).join('\n');
      };

      const archetypeDefs = modelTypes.length > 0
        ? modelTypes.map(t => {
            const bits = [`• ${t.name}${t.tagline ? ` — ${t.tagline}` : ''}`];
            if (t.description) bits.push(`  ${t.description}`);
            if (t.superpowers && t.superpowers.length) {
              bits.push(`  Hallmark strengths: ${t.superpowers.join(', ')}`);
            }
            return bits.join('\n');
          }).join('\n')
        : '(No archetype definitions available)';

      const isIndividual = modelClass !== 'organizational';
      const subjectPlural = isIndividual ? 'respondents' : 'organizations';

      const dated = assessments.filter(a => a.completedAt);
      const dateRange = dated.length > 0
        ? `${new Date(Math.min(...dated.map(a => a.completedAt!.getTime()))).toLocaleDateString()} to ${new Date(Math.max(...dated.map(a => a.completedAt!.getTime()))).toLocaleDateString()}`
        : 'N/A';

      const overlapLines = agg.overlapPairs.slice(0, 8)
        .map(({ pair, count }) => `- ${pair}: ${count}`).join('\n') || '- (insufficient data)';

      const prompt = `You are a transformation expert from The Synozur Alliance LLC analyzing the results of "${modelName}", an ARCHETYPE / TYPE assessment (not a scored maturity model). Each respondent is sorted into a dominant archetype based on how their answers vote across the defined types.

${knowledgeContext ? `KNOWLEDGE BASE / GROUNDING (use this to interpret archetype meaning, traits, and overlaps):\n${knowledgeContext}\n\n` : ''}ARCHETYPE DEFINITIONS:
${archetypeDefs}

CRITICAL INSTRUCTIONS:
- This is NOT a maturity or scored assessment. There are NO numeric scores, no "out of X", and no ranking of archetypes as better or worse. Every archetype is equally valid.
- Analyze the POPULATION DISTRIBUTION across archetypes, DEMOGRAPHIC patterns in who lands in which archetype, and the OVERLAP / COMMONALITY between archetypes (which archetypes frequently co-occur as people's strongest secondary tendencies).
- Ground your interpretation of each archetype's meaning, strengths, and blind spots in the archetype definitions and knowledge base above.
- Do NOT comment on data quality, missing demographics, completion rates, or survey methodology.

POPULATION: ${total} ${subjectPlural} | Date range: ${dateRange}

ARCHETYPE DISTRIBUTION (dominant archetype per respondent):
${fmtCounts(archetypeCounts, total)}

OVERALL PROPENSITY (share of all answer-votes across the population):
${fmtCounts(propensityByName, totalVotes)}

ARCHETYPE OVERLAP (most common "primary → strongest secondary" pairings):
${overlapLines}

${fmtCrossTab(byIndustry) ? `ARCHETYPE BY INDUSTRY:\n${fmtCrossTab(byIndustry)}\n\n` : ''}${fmtCrossTab(bySize) ? `ARCHETYPE BY COMPANY SIZE:\n${fmtCrossTab(bySize)}\n\n` : ''}${fmtCrossTab(byRole) ? `ARCHETYPE BY ROLE:\n${fmtCrossTab(byRole)}\n\n` : ''}Provide a comprehensive analysis in JSON format:
{
  "summary": "2-3 paragraph executive summary of what the archetype distribution reveals about this population — the dominant identities, how concentrated or varied the population is, and what the patterns mean. Reference archetype meanings from the knowledge base.",
  "keyFindings": ["4-6 findings about the archetype distribution, demographic patterns, and notable concentrations or gaps"],
  "trends": ["3-5 patterns across segments or over time — e.g., which roles or industries skew toward which archetypes"],
  "recommendations": ["3-5 actionable recommendations for engaging or developing this population given its archetype mix"],
  "strengthAreas": ["The 3-4 most prevalent or defining archetypes in this population, by name"],
  "improvementAreas": ["3-4 underrepresented archetypes OR common growth edges/blind spots for the dominant archetypes, by name"]
}

ABSOLUTE RULES FOR YOUR RESPONSE:
- Refer to archetypes by their names. Never invent archetypes not listed above.
- Never imply one archetype is better than another and never assign numeric scores.
- "strengthAreas" = most prevalent/defining archetypes; "improvementAreas" = underrepresented archetypes or growth edges — NOT data-collection advice.
- ${isIndividual ? 'Use individual-centric language (respondents, people, professionals).' : 'Reference organizations appropriately.'}`;

      const response = await this.callProvider(prompt, false);

      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('Failed to parse AI response as JSON');
      }

      const parsed = JSON.parse(jsonMatch[0]);

      return {
        summary: parsed.summary || "Analysis complete.",
        keyFindings: parsed.keyFindings || [],
        trends: parsed.trends || [],
        recommendations: parsed.recommendations || [],
        strengthAreas: parsed.strengthAreas || [],
        improvementAreas: parsed.improvementAreas || []
      };
    } catch (error) {
      console.error('Error generating archetype assessment insights:', error);
      throw new Error('Failed to generate assessment insights: ' + (error instanceof Error ? error.message : 'Unknown error'));
    }
  }

  // Fallback recommendations when AI is unavailable
  private getFallbackRecommendations(context: RecommendationContext): GeneratedRecommendation[] {
    const { dimensions, scores } = context;
    
    // Find lowest scoring dimensions
    const sortedDimensions = dimensions
      .map(d => ({ dimension: d, score: scores[d.id] || 0 }))
      .sort((a, b) => a.score - b.score)
      .slice(0, 3);

    return sortedDimensions.map((item, index) => ({
      priority: index === 0 ? 'high' as const : 'medium' as const,
      title: `Improve ${item.dimension.label}`,
      description: `Focus on enhancing capabilities in ${item.dimension.label}. Current score indicates significant room for improvement.`,
      expectedOutcome: `Increased maturity in ${item.dimension.label} leading to better overall organizational performance.`,
      resources: [
        {
          title: `${item.dimension.label} Best Practices`,
          url: 'https://www.synozur.com/resources',
          source: 'synozur' as const
        }
      ]
    }));
  }
}

// Export singleton instance
export const aiService = new AIService();

// Export types
export type { AIService };