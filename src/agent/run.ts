import "dotenv/config";
import { generateText, streamText, type ModelMessage } from "ai";
import { groq } from "@ai-sdk/groq";
import { tools } from "./tools/index.ts";
import { executeTool } from "./executeTools.ts";
import { SYSTEM_PROMPT } from "./system/prompt.ts";
import { getTracer, Laminar } from "@lmnr-ai/lmnr";
import type { AgentCallbacks, ToolCallInfo } from "../types.ts";

import { filterCompatibleMessages } from "./system/filterMessages.ts";
Laminar.initialize({
    projectApiKey: process.env.LMNR_PROJECT_API_KEY,
});

const MODEL_NAME = "qwen/qwen3-32b";

export async function runAgent(
    userMessage: string,
    conversationHistory: ModelMessage[],
    callbacks: AgentCallbacks,
): Promise<ModelMessage[]> {
    // const { text, toolCalls } = await generateText({
    //     model: groq(MODEL_NAME),
    //     prompt: userMessage,
    //     system: SYSTEM_PROMPT,
    //     tools,
    //     experimental_telemetry: {
    //         isEnabled: true,
    //         tracer: getTracer(),
    //     },
    // });

    // console.log("done");

    // toolCalls.forEach(async (tc) => {
    //     console.log(await executeTool(tc.toolName, tc.input));
    // });

    const workingHistory = filterCompatibleMessages(conversationHistory);

    const messages: ModelMessage[] = [
        { role: "system", content: SYSTEM_PROMPT },
        ...workingHistory,
        { role: "user", content: userMessage },
    ];

    let fullResponse = "";

    while (true) {
        const result = streamText({
            model: groq(MODEL_NAME),
            messages,
            tools,
            experimental_telemetry: {
                isEnabled: true,
                tracer: getTracer(),
            },
        });

        const toolCalls: ToolCallInfo[] = [];
        let currentText = "";
        let streamError: Error | null = null;

        try {
            for await (const chunk of result.fullStream) {
                if (chunk.type === "text-delta") {
                    currentText += chunk.text;
                    callbacks.onToken(chunk.text);
                }

                if (chunk.type === "tool-call") {
                    const input = "input" in chunk ? chunk.input : {};
                    toolCalls.push({
                        toolCallId: chunk.toolCallId,
                        toolName: chunk.toolName,
                        args: input as any,
                    });
                    callbacks.onToolCallStart(chunk.toolName, input);
                }
            }
        } catch (e) {
            streamError = e as Error;

            if (
                !currentText &&
                !streamError.message.includes("No output generated")
            ) {
                throw streamError;
            }
        }

        fullResponse += currentText;

        // First breaking out of the loop, if there's error
        if (streamError && !currentText) {
            fullResponse = "Sorry about that.";
            callbacks.onToken(fullResponse);
            break;
        }

        const finishReason = await result.finishReason;

        // Second breaking out of the loop, if the agent finished and it isn't asking for tool use
        if (finishReason !== "tool-calls" || toolCalls.length === 0) {
            const responseMessages = await result.response;
            messages.push(...responseMessages.messages);
            break;
        }

        // Here we reach the toolCall handling part, so it shouldn't break;
        const responseMessages = await result.response;
        messages.push(...responseMessages.messages);

        for (const tc of toolCalls) {
            const result = await executeTool(tc.toolName, tc.args);
            callbacks.onToolCallEnd(tc.toolName, result);

            messages.push({
                role: "tool",
                content: [
                    {
                        type: "tool-result",
                        toolCallId: tc.toolName,
                        toolName: tc.toolName,
                        output: {
                            type: "text",
                            value: result,
                        },
                    },
                ],
            });
        }
    }

    callbacks.onComplete(fullResponse);
    return messages;
}
