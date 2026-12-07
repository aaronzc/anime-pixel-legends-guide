with open('src/lib/i18n/messages/types.ts', 'r') as f:
    content = f.read()

# Only expand MediaKey - the minimal change needed
old_media_key = 'export type MediaKey = "homeHero" | "gameIcon";'
new_media_key = '''export type MediaKey =
  | "homeHero"
  | "gameIcon"
  | "listingHero"
  | "promoAwaken"
  | "promoSecrets"
  | "promoGuild"
  | "pass-2100116130"
  | "pass-2094393419"
  | "pass-2074504677"
  | "pass-2075542770"
  | "pass-2075980738"
  | "pass-2075380687"
  | "pass-2075926651"
  | "pass-2079236311";'''

if old_media_key in content:
    content = content.replace(old_media_key, new_media_key)
    print("MediaKey expanded")
else:
    print("MediaKey pattern not found")

with open('src/lib/i18n/messages/types.ts', 'w') as f:
    f.write(content)
