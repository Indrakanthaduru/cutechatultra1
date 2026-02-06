import { convertToModelMessages, streamText } from 'ai';
import { google } from '@ai-sdk/google';

export async function POST(req: Request) {
  const { messages, selectedChatModel } = await req.json();

  // Extract the model name (e.g., "google/gemini-2.5-flash-lite" -> "gemini-2.5-flash-lite")
  const modelId = selectedChatModel 
    ? selectedChatModel.split('/').pop() 
    : 'gemini-2.5-flash-lite';

  const result = streamText({
    model: google(modelId),
    messages: await convertToModelMessages(messages),
  });

  return result.toUIMessageStreamResponse();
}