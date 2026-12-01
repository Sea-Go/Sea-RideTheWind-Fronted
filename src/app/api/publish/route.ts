import { promises as fs } from "fs";
import { NextRequest, NextResponse } from "next/server";
import path from "path";

const escapeYamlString = (value: string) => value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

export async function POST(request: NextRequest) {
  try {
    const { title, content, cover } = await request.json();

    if (typeof title !== "string" || !title.trim()) {
      return NextResponse.json({ success: false, error: "文章标题不能为空" }, { status: 400 });
    }

    if (typeof content !== "string" || !content.trim()) {
      return NextResponse.json({ success: false, error: "文章内容不能为空" }, { status: 400 });
    }

    // AI 文生图封面已下线:封面仅取调用方显式传入的地址。
    const finalCover = typeof cover === "string" && cover.trim() ? cover.trim() : "";

    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const hour = String(now.getHours()).padStart(2, "0");
    const minute = String(now.getMinutes()).padStart(2, "0");
    const second = String(now.getSeconds()).padStart(2, "0");
    const fileName = `${year}${month}${day}${hour}${minute}${second}.md`;

    const filePath = path.join(process.cwd(), "public", fileName);

    const frontmatter = `---\ntitle: "${escapeYamlString(title.trim())}"\ncover: "${escapeYamlString(finalCover)}"\npublishedAt: "${now.toISOString()}"\n---\n\n`;
    await fs.writeFile(filePath, `${frontmatter}${content}`, "utf-8");

    return NextResponse.json({
      success: true,
      path: `/${fileName}`,
      title: title.trim(),
      cover: finalCover,
    });
  } catch (error) {
    console.error("Failed to save markdown file:", error);
    return NextResponse.json({ success: false, error: "保存文件失败" }, { status: 500 });
  }
}
