import { generateText, stepCountIs, tool, type Tool, type ToolSet } from "ai";
import { groq } from "@ai-sdk/groq";
import { z } from "zod";

import type {
    EvalData,
    SingleTurnResult,
    MultiTurnEvalData,
    MultiTurnResult,
} from "./types.ts";
import { buildMessages } from "./utils.ts";

const TOOL_DEFINITIONS: any = {
    readFile: {
        description: `Read the contents of a file at the specified path`,
        parameters: z.object({
            path: z
                .string()
                .describe("The path to the file that you want to read"),
        }),
    },
    writeFile: {
        description: `Write given content to the file at the given path`,
        parameters: z.object({
            path: z
                .string()
                .describe("The path to the file that you want to write to"),
            content: z
                .string()
                .describe(`The content you want to write to the file`),
        }),
    },
    listFiles: {
        description: `List all the files in a directory`,
        parameters: z.object({
            path: z
                .string()
                .describe(
                    "The path of the directory in which you want to list all the files",
                ),
        }),
    },
    deleteFile: {
        description: `Delete a file at the specified path`,
        parameters: z.object({
            path: z
                .string()
                .describe("The path to the file that you want to delete"),
        }),
    },
    runCommand: {
        description: `Execute a shell command and return its output`,
        parameters: z.object({
            command: z.string().describe("The shell command to execute"),
        }),
    },
};

export const singleTurnExecutorWithMocks = async (data: EvalData) => {
    const messages = buildMessages(data);

    const tools: ToolSet = {};
    for (const toolName of data.tools) {
        const def = TOOL_DEFINITIONS[toolName];

        if (def) {
            tools[toolName] = tool({
                description: def.description,
                inputSchema: def.parameters,
            });
        }
    }

    const { toolCalls } = await generateText({
        model: groq("qwen/qwen3-32b"),
        messages,
        tools,
        stopWhen: stepCountIs(1),
        temperature: data.config?.temperature ?? undefined,
    });

    const calls = toolCalls.map((tc) => ({
        toolName: tc.toolName,
        args: "args" in tc ? tc.args : {},
    }));

    const toolNames = calls.map((tc) => tc.toolName);

    return {
        toolCalls,
        toolNames,
        selectedAny: toolNames.length > 0,
    };
};
