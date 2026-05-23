import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY;
if (!supabaseUrl || !supabaseKey) {
  throw new Error('Missing SUPABASE env vars');
}
const supabase = createClient(supabaseUrl, supabaseKey);

(async () => {
  const { data: slotData, error: slotError } = await supabase
    .from('venue_slots')
    .select('id,venue_id,date,start_time,end_time,status')
    .limit(20);
  console.log('slotError=', slotError);
  console.log('slotRows=', slotData?.length);
  console.log(JSON.stringify(slotData, null, 2));

  const { data: venueData, error: venueError } = await supabase
    .from('venues')
    .select('id,name,vendor_id,price_per_hour,open_time,close_time')
    .limit(20);
  console.log('venueError=', venueError);
  console.log('venueRows=', venueData?.length);
  console.log(JSON.stringify(venueData, null, 2));
})();
