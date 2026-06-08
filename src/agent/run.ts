import "dotenv/config";
import { generateText, type ModelMessage } from "ai";
import { groq } from "@ai-sdk/groq";
import { tools } from "./tools/index";
import { executeTool } from "./executeTools";
import { SYSTEM_PROMPT } from "./system/prompt";
import type { AgentCallbacks } from "../types";
const MODEL_NAME = "qwen/qwen3-32b";

export const runAgent = async (
    userMessage: string,
    conversationHistory: ModelMessage[],
    callbacks: AgentCallbacks,
) => {
    const { text, toolCalls } = await generateText({
        model: groq(MODEL_NAME),
        prompt: userMessage,
        system: SYSTEM_PROMPT,
        tools,
    });

    console.log({ text, toolCalls });

    toolCalls.forEach(async (tc) => {
        console.log(await executeTool(tc.toolName, tc.input));
    });
};

runAgent("What is the current date time right now");
