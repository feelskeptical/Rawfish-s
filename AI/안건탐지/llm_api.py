import httpx
import os

async def call_llm_api(prompt: str) -> str:
    api_key = os.getenv('GMS_KEY')
    url = "https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}"
    }
    data = {
        "model": "gpt-4o-mini",
        "messages": [
            {"role": "developer", "content": "You are a helpful assistant."},
            {"role": "user", "content": prompt}
        ]
    }
    async with httpx.AsyncClient() as client:
        response = await client.post(url, headers=headers, json=data)
        response.raise_for_status()  # Raise an error for bad responses
        return response.json()['choices'][0]['message']['content']

async def summarize_text_stub(text: str) -> Tuple[str, List[str]]:
    text = text.strip()
    if not text:
        return "", []

    # Call the LLM API instead of dummy summary
    summary = await call_llm_api(text)

    # Extract keywords (simple example)
    keywords = summary.split()[:8]  # Just an example, adjust as needed
    return summary, keywords
