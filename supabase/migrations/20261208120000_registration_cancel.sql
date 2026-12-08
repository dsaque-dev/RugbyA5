-- Un responsable d'équipe peut annuler l'inscription de son équipe tant que les inscriptions sont ouvertes.
-- Après la clôture, seul l'administrateur peut la retirer.
drop policy if exists registrations_delete_own on public.registrations;
create policy registrations_delete_own on public.registrations for delete to authenticated
  using (public.is_team_manager(team_id) and public.registration_open(tournament_id));
