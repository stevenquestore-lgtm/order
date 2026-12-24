update public.bc_winter_gift_network_state
set next_drop_at=greatest(next_drop_at,clock_timestamp()+interval '2 minutes'),
    updated_at=clock_timestamp()
where singleton=true;
