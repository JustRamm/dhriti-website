import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL ||
  "https://kxujswlctxllitlyfmab.supabase.co";
const supabaseKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  "sb_publishable_CrbVmIkV3BR-32dqyEhpyw_3_Mds2nF";

export const supabase = createClient(supabaseUrl, supabaseKey);
