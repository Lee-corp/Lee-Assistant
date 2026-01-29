import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
}

export interface CompanyInfo {
  name: string;
  description?: string;
  industry?: string;
  website?: string;
  searchResults: WebSearchResult[];
}

@Injectable()
export class WebSearchService {
  private readonly logger = new Logger(WebSearchService.name);

  constructor(private configService: ConfigService) {}

  /**
   * Search the web for company information using a search API.
   * Currently supports: Serper (Google Search API), or falls back to a simple scraper.
   */
  async searchCompany(companyName: string): Promise<CompanyInfo> {
    this.logger.log(`Searching for company information: ${companyName}`);

    const serperApiKey = this.configService.get('SERPER_API_KEY');

    if (serperApiKey) {
      return this.searchWithSerper(companyName, serperApiKey);
    }

    // Fallback: return basic info with suggestion to configure search API
    this.logger.warn('No search API configured. Set SERPER_API_KEY for web search capabilities.');
    return {
      name: companyName,
      description: 'Web search not configured. Please set SERPER_API_KEY in environment variables.',
      searchResults: [],
    };
  }

  private async searchWithSerper(companyName: string, apiKey: string): Promise<CompanyInfo> {
    try {
      const response = await axios.post(
        'https://google.serper.dev/search',
        {
          q: `${companyName} company information`,
          num: 5,
        },
        {
          headers: {
            'X-API-KEY': apiKey,
            'Content-Type': 'application/json',
          },
        }
      );

      const data = response.data;
      const searchResults: WebSearchResult[] = (data.organic || []).slice(0, 5).map((result: any) => ({
        title: result.title,
        url: result.link,
        snippet: result.snippet,
      }));

      // Extract knowledge graph if available
      const knowledgeGraph = data.knowledgeGraph;
      
      return {
        name: companyName,
        description: knowledgeGraph?.description || searchResults[0]?.snippet,
        industry: knowledgeGraph?.type,
        website: knowledgeGraph?.website,
        searchResults,
      };
    } catch (error) {
      this.logger.error(`Failed to search for company: ${error}`);
      return {
        name: companyName,
        description: 'Failed to retrieve company information',
        searchResults: [],
      };
    }
  }

  /**
   * Format company info for LLM consumption
   */
  formatForLLM(info: CompanyInfo): string {
    let result = `## Company Information: ${info.name}\n\n`;

    if (info.description) {
      result += `**Description:** ${info.description}\n\n`;
    }
    if (info.industry) {
      result += `**Industry:** ${info.industry}\n\n`;
    }
    if (info.website) {
      result += `**Website:** ${info.website}\n\n`;
    }

    if (info.searchResults.length > 0) {
      result += `**Search Results:**\n`;
      info.searchResults.forEach((r, i) => {
        result += `${i + 1}. **${r.title}**\n   ${r.snippet}\n   URL: ${r.url}\n\n`;
      });
    }

    return result;
  }
}
