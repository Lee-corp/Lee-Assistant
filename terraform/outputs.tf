output "rds_endpoint" {
  description = "The connection endpoint for the RDS instance"
  value       = aws_db_instance.lee_postgres.endpoint
}

output "rds_password" {
  description = "The generated password for the database (keep this secret!)"
  value       = random_password.db_password.result
  sensitive   = true
}

output "rds_username" {
  description = "The master username for the database"
  value       = aws_db_instance.lee_postgres.username
}

output "rds_db_name" {
  description = "The name of the database"
  value       = aws_db_instance.lee_postgres.db_name
}
