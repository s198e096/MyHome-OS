# MyHouse OS

MyHouse OS keeps track of your home's systems, maintenance tasks, costs and documents.

## Connect MyHouse OS to Claude or ChatGPT

You can connect your MyHouse OS account to an AI app over MCP (Model Context Protocol), then ask about your home or update it from a normal chat.

You need a MyHouse OS account with an email and password, and this server URL:

```
https://caatcieczlfisnqckfdq.supabase.co/functions/v1/mcp-server
```

Only Claude, Claude Code and ChatGPT are supported. Other apps are refused when they try to connect.

### Claude (web, desktop and mobile)

1. On [claude.ai](https://claude.ai), open **Settings → Connectors** and choose **Add custom connector**.
2. Name it `MyHouse OS` and paste the server URL. Leave the OAuth client ID and secret blank.
3. Click **Connect** and sign in with your MyHouse OS email and password.

The connector is then available wherever you use that Claude account.

### Claude Code

1. Add the server:

   ```bash
   claude mcp add --transport http myhouse-os https://caatcieczlfisnqckfdq.supabase.co/functions/v1/mcp-server
   ```

2. Start Claude Code, run `/mcp`, select `myhouse-os` and choose to authenticate.
3. Sign in with your MyHouse OS email and password in the browser window that opens.

### ChatGPT

Custom connectors may depend on your ChatGPT plan, and menu names can change.

1. In ChatGPT on the web, turn on **Developer mode** in the apps/connectors settings.
2. Create a new app or connector and paste the server URL.
3. Choose **OAuth** for authentication. If asked how to register the client, choose **Dynamic Client Registration (DCR)**.
4. Connect and sign in with your MyHouse OS email and password.

### What you can ask

| | View | Add | Edit | Delete |
|---|---|---|---|---|
| Systems | ✓ | ✓ | ✓ | ✓ |
| Tasks | ✓ | ✓ | ✓, or mark complete | ✓ |
| Expenses | ✓ | ✓ | ✓ | ✓ |
| Documents | ✓ | ✓ | ✓ | |

For example:

- "What maintenance is due this month?"
- "Add a task to clean the gutters every six months, starting April 1."
- "Log $180 for the furnace tune-up today."

### Privacy and safety

- The AI app you connect can read and change the home data in your account. It can't see other accounts.
- Your password goes to MyHouse OS, not to the AI app. The sign-in page should be at `my-home-os.vercel.app`; don't enter your password if it's anywhere else.
- Deleting can't be undone. Review what the AI app is about to do before approving a delete.
- To stop using the connection, remove the MyHouse OS connector in your AI app's settings.

### Troubleshooting

| Problem | What to do |
|---|---|
| "Incorrect email or password" | Use the same email and password as in the MyHouse OS app. |
| "This server only accepts connections from Claude and ChatGPT" | The app you're connecting isn't supported. |
| "Unknown client or redirect_uri" | Remove the connector, then add it again. |
| It worked before but now asks you to sign in | Reconnect from your AI app's connector settings. |

Still stuck? Email support@myhouseos.com.
