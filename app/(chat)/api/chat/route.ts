import { convertToModelMessages, streamText } from 'ai';
import { google } from '@ai-sdk/google';

export async function POST(req: Request) {
  const { messages } = await req.json();

  const result = streamText({
    model: google('gemini-2.0-flash-exp'),
    messages: await convertToModelMessages(messages),
  });

  return result.toUIMessageStreamResponse();
}