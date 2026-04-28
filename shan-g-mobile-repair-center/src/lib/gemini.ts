import { GoogleGenAI } from "@google/genai";

const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function diagnoseIssue(deviceModel: string, category: string, answers: string, imageBase64?: string) {
  try {
    const parts: any[] = [{ text: `
      You are a Senior Laboratory Diagnostic Engineer at SHAN G. MOBILE REPAIR CENTER in Karachi. 
      Analyze the following mobile device symptoms and provide a technical diagnostic report.
      Device: ${deviceModel}
      Problem Category: ${category}
      Symptoms Described: ${answers}
      ${imageBase64 ? "ALSO ANALYZE THE ATTACHED IMAGE FOR PHYSICAL DAMAGE SIGNS." : ""}

      GUIDELINES:
      1. Pinpoint the TECHNICAL ROOT CAUSE using high-level repair keywords (e.g., "IC Short", "Lasso Flex", "MOSFET Failure", "Panel Crack").
      2. Maintain a professional laboratory tone.
      3. In "technical_notes", provide 2-3 technical observations ONLY IN ROMAN URDU focusing on hardware component status.
      4. In "user_suggestions", ONLY suggest 1-2 very quick user checks. If the issue is hardware-related (as most are), explicitly tell them to visit SHAN G. LAB for physical inspection. ONLY IN ROMAN URDU.
      5. If it's a hardware issue (likelihood > 60%), suggest a shop visit.

      Provide output in EXACTLY this JSON format:
      {
        "possible_issues": [
          { 
            "name": "Keyword/Short Technical Name", 
            "likelihood_label": "Very Likely" | "Less Likely" | "Least Likely", 
            "percentage": number,
            "technical_notes": ["Brief hardware note in Roman Urdu"],
            "user_suggestions": ["Quick check OR 'Shop visit recommended' in Roman Urdu"]
          }
         ]
      }
      Return at most 2-3 issues. Be precise and keyword-focused.
    ` }];

    if (imageBase64) {
      const base64Data = imageBase64.split(",")[1];
      parts.push({
        inlineData: {
          data: base64Data,
          mimeType: "image/jpeg"
        }
      });
    }

    const response = await genAI.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [{ role: "user", parts }]
    });

    const text = response.text || "";
    // Basic JSON extraction in case of markdown wrapping
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      // Normalize technical_notes to troubleshooting_steps for backward compatibility with UI if needed, 
      // but I'll update the UI too.
      return parsed;
    }
    throw new Error("Invalid AI response");
  } catch (error) {
    console.error("Diagnosis error:", error);
    return {
      possible_issues: [
        { name: "General Hardware Failure", likelihood_label: "Less Likely", percentage: 50, technical_notes: ["Physical inspection zaroori hai."] }
      ]
    };
  }
}
