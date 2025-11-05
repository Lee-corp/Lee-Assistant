import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import { Opportunity } from 'src/entities';

@Injectable()
export class TempTableService {
  private readonly logger = new Logger(TempTableService.name)

  constructor(
    @InjectDataSource()
    private dataSource: DataSource,
  ) {}

  async createTempTable(tempTableName: string, manager?: EntityManager): Promise<void> {
    const queryRunner = manager ?? this.dataSource
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ${tempTableName} 
      AS SELECT * FROM opportunities
      WHERE 1=0
    `); // WHERE 1=0 is added to skip adding any rows that can exist in the opportunities table
  }

  async dropTempTable(tempTableName: string, manager?: EntityManager): Promise<void> {
    const queryRunner = manager ?? this.dataSource
    await queryRunner.query(`
      DROP TABLE IF EXISTS ${tempTableName}
    `);
  }

  async insertIntoTempTable(tempTableName: string, data: Opportunity[], manager?: EntityManager): Promise<void> {
    if (data.length === 0) return;

    const metadata = this.dataSource.getMetadata(Opportunity)
    const columnMappings = metadata.columns.filter(c => !c.isGenerated).reduce<Record<string, string>>((acc, b) => ({
      ...acc,
      [b.propertyName]: b.databaseName,
    }), {})
    const queryRunner = manager ?? this.dataSource
    const chunkSize = 5000
    const columns = Object.keys(columnMappings);
    console.log(data[10])

    for (let i = 0; i < data.length; i+=chunkSize) {
      const chunk = data.slice(i, i + chunkSize)
      this.logger.log(`Inserting chunk ${i} to ${i + chunk.length} out of ${data.length}`)
      const values = chunk.map(row => 
        `(${columns.map(col => typeof row[col] === 'string'
            ? `'${row[col]}'`
            : row[col] === undefined || row[col] === null
              ? 'null'
              : row[col] instanceof Date
                ? row[col].getTime()
                : row[col]).join(', ')})`
      ).join(', ');

      await queryRunner.query(`
        INSERT INTO ${tempTableName} (${columns.map(c => columnMappings[c]).join(', ')}) 
        VALUES ${values}
      `);
    }
  }

  async selectFromTempTable(tempTableName: string, whereClause?: string, manager?: EntityManager): Promise<any[]> {
    const queryRunner = manager ?? this.dataSource
    const query = `SELECT * FROM ${tempTableName}` + (whereClause ? ` WHERE ${whereClause}` : '');
    return await queryRunner.query(query);
  }

  async updateTempTable(tempTableName: string, setClause: string, whereClause?: string): Promise<void> {
    const query = `UPDATE ${tempTableName} SET ${setClause}` + (whereClause ? ` WHERE ${whereClause}` : '');
    await this.dataSource.query(query);
  }

  async deleteFromTempTable(tempTableName: string, whereClause?: string): Promise<void> {
    const query = `DELETE FROM ${tempTableName}` + (whereClause ? ` WHERE ${whereClause}` : '');
    await this.dataSource.query(query);
  }

  async withTempTransaction(tempTableName: string, opportunities: Opportunity[], callback: (manager: EntityManager) => Promise<void>) {
    this.dataSource.transaction(async manager => {
      await this.createTempTable(tempTableName, manager)

      await this.insertIntoTempTable(tempTableName, opportunities, manager)

      await callback(manager)
      
      await this.dropTempTable(tempTableName, manager)
    })
  }
}
