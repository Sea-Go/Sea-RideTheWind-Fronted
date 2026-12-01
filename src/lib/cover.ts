import { runCoverPipeline } from "@/lib/pipeline/cover-pipeline";

export const generateCoverAssetFromContent = async ({
  title,
  content,
}: {
  title?: string;
  content: string;
}) => runCoverPipeline({ title, content });
