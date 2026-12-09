-- Un responsable ne peut annuler que l'inscription encore « à traiter » : une équipe retenue (ou en liste d'attente) par l'administrateur ne disparaît plus sans qu'il le sache.
drop policy if exists registrations_delete_own on public.registrations;
create policy registrations_delete_own on public.registrations for delete to authenticated
  using (public.is_team_manager(team_id) and public.registration_open(tournament_id) and status = 'registered');
