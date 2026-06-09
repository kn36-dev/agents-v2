import { tools } from "./tools/index.js";
export type Toolname = keyof typeof tools;

export const executeTool = async (name: string, args: any) => {
    const tool = tools[name as Toolname];

    if (!tool) {
        return `Unknown tool, this is not exist`;
    }

    const execute = tool.execute;

    if (!execute) {
        return `This is not a registered tool`;
    }

    const results = await execute(args, {
        toolCallId: "",
        messages: [],
    });

    return String(results);
};
