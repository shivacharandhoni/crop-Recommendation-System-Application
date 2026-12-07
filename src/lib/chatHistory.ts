import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type ChatConversation = Tables<"conversations">;
export type SavedChatMessage = Tables<"messages">;

export async function listMyConversations(userId: string) {
  const { data, error } = await supabase.from("conversations")
    .select("id,user_id,title,created_at,updated_at")
    .eq("user_id", userId).order("updated_at", { ascending: false }).limit(50);
  if (error) throw error;
  return data ?? [];
}

export async function createConversation(userId: string, title: string) {
  const { data, error } = await supabase.from("conversations")
    .insert({ user_id: userId, title: title.trim().slice(0, 80) || "New chat" })
    .select("id,user_id,title,created_at,updated_at").single();
  if (error) throw error;
  return data;
}

export async function renameConversation(userId: string, conversationId: string, title: string) {
  const { error } = await supabase.from("conversations")
    .update({ title: title.trim().slice(0, 80) || "New chat" })
    .eq("id", conversationId).eq("user_id", userId);
  if (error) throw error;
}

export async function deleteConversation(userId: string, conversationId: string) {
  const { error } = await supabase.from("conversations").delete()
    .eq("id", conversationId).eq("user_id", userId);
  if (error) throw error;
}

export async function deleteMyConversations(userId: string) {
  const { error } = await supabase.from("conversations").delete().eq("user_id", userId);
  if (error) throw error;
}

export async function loadConversationMessages(conversationId: string) {
  const { data, error } = await supabase.from("messages")
    .select("id,conversation_id,role,content,is_context,is_voice,created_at")
    .eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(200);
  if (error) throw error;
  return data ?? [];
}

export async function saveChatMessage(input: {
  conversationId: string; role: "user" | "assistant"; content: string; isContext?: boolean; isVoice?: boolean;
}) {
  const { error } = await supabase.from("messages").insert({
    conversation_id: input.conversationId,
    role: input.role,
    content: input.content.slice(0, 12000),
    is_context: input.isContext ?? false,
    is_voice: input.isVoice ?? false,
  });
  if (error) throw error;
}
